package com.pdig.uivnext.globe

import android.graphics.Bitmap
import com.pdig.app.BuildConfig
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.unit.IntSize
import com.pdig.uivnext.model.RegionPresentation
import com.pdig.uivnext.model.VGlobeState
import com.pdig.uivnext.model.VTestIds
import com.pdig.uivnext.theme.PdigV2Colors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.collect
import kotlin.math.roundToInt
import kotlin.math.sqrt
/** Globe 渲染就绪状态（brief §10：证据截图前置条件 = TEXTURE_READY；禁止截黑球冒充 PASS）。 */
enum class GlobeRenderState { LOADING, TEXTURE_READY, FALLBACK, ERROR }

private const val YAW_PER_SEC = 0.8f // idle rotation deg/sec（极慢；交互后暂停）
private const val IDLE_TEXTURE_REFRESH_MS = 15_000L
private const val MAX_ZOOM = 3.0f
private const val MIN_ZOOM = 0.65f
private const val DRAG_TEXTURE_MAX_PX = 144
private const val DRAG_CAMERA_STEP_DEG = 2.5f
private const val DRAG_COOLDOWN_MS = 180L

/** Return a new camera without treating a multi-touch pinch as a tap on region nodes. */
internal fun applyGlobeTransform(camera: GlobeCamera, pan: Offset, pinch: Float): GlobeCamera =
    camera.copy(
        yawDeg = camera.yawDeg - pan.x * .35f,
        pitchDeg = (camera.pitchDeg - pan.y * .35f).coerceIn(-60f, 60f),
        zoom = (camera.zoom * pinch).coerceIn(MIN_ZOOM, MAX_ZOOM),
    )

private fun sampledGlobeCamera(camera: GlobeCamera, manipulating: Boolean): GlobeCamera {
    if (!manipulating) return camera
    fun quantize(v: Float) = (v / DRAG_CAMERA_STEP_DEG).roundToInt() * DRAG_CAMERA_STEP_DEG
    return camera.copy(
        yawDeg = quantize(camera.yawDeg),
        pitchDeg = quantize(camera.pitchDeg),
        zoom = (camera.zoom * 20f).roundToInt() / 20f,
    )
}


/** Globe 交互状态（由父级持有，供状态机与截图参数使用）。 */
class GlobeController(
    initialCamera: GlobeCamera = focusCamera(16f, 107f),
) {
    var camera by mutableStateOf(initialCamera)
    var hoveredRegion: RegionPresentation? by mutableStateOf(null)
    var selectedRegion: String? by mutableStateOf(null)
    var interactive by mutableStateOf(true)
    var state by mutableStateOf(VGlobeState.GLOBAL)
    /** Gesture quality changes within a session, never writes to canonical data. */
    var isManipulating by mutableStateOf(false)
    /** Prevent canceled expensive frames from piling up and starving fresh gestures. */
    internal val frameMutex = Mutex()
    fun zoomBy(multiplier: Float) {
        camera = camera.copy(zoom = (camera.zoom * multiplier).coerceIn(MIN_ZOOM, MAX_ZOOM))
    }

    /** 纹理地球渲染就绪状态；screenshot 测试必须等到 TEXTURE_READY（合理 timeout）。 */
    var renderState by mutableStateOf(GlobeRenderState.LOADING)

    /** 渲染几何（画布中心/半径 px；供 GlobeEvidenceContract 计算 mean luminance / non-black ratio）。 */
    var renderCenterPx by mutableStateOf(Offset.Zero)
    var renderRadiusPx by mutableStateOf(0f)

    /** 渲染失败原因（GlobeRenderState.ERROR 时供诊断；证据截图只认 TEXTURE_READY）。 */
    var renderError: String? by mutableStateOf(null)

    /**
     * Retain the last *real textured frame* across Now → Infrastructure recomposition.
     * These fields are presentation cache only, bounded to one bitmap and one camera key;
     * they are not persisted into Canonical or PersonalReality.
     */
    internal var lastTexturedFrame: GlobeRenderedFrame? = null

    fun focusRegion(region: RegionPresentation) {
        val target = focusCamera(region.latitude.toFloat(), region.longitude.toFloat())
        camera = camera.copy(yawDeg = target.yawDeg, pitchDeg = target.pitchDeg, zoom = camera.zoom.coerceAtLeast(1.3f))
        selectedRegion = region.regionCode
        hoveredRegion = region
        state = VGlobeState.REGION_SELECTED
    }

    fun backToGlobal() {
        selectedRegion = null
        hoveredRegion = null
        camera = camera.copy(zoom = 1f)
        state = VGlobeState.GLOBAL
    }
}

private data class GlobeRenderRequest(
    val camera: GlobeCamera,
    val manipulating: Boolean,
    val yawBase: Float,
)

/** Bitmap, render camera, and key must enter Compose as one coherent frame. */
internal data class GlobeRenderedFrame(
    val bitmap: Bitmap,
    val key: String,
    val camera: GlobeCamera,
)

private fun globeMetrics(size: IntSize, zoom: Float): Pair<Offset, Float> {
    val d = minOf(size.width, size.height).toFloat()
    val radius = d * 0.36f * zoom
    return Offset(size.width / 2f, size.height / 2f) to radius
}

private fun globeMetrics(size: Size, zoom: Float): Pair<Offset, Float> {
    val d = minOf(size.width, size.height)
    val radius = d * 0.36f * zoom
    return Offset(size.width / 2f, size.height / 2f) to radius
}

private fun anchorScreen(
    region: RegionPresentation,
    cam: GlobeCamera,
    center: Offset,
    radius: Float,
): Pair<Offset, Float>? {
    val p = project(latLonToVec(region.latitude.toFloat(), region.longitude.toFloat()), cam, radius, center.x, center.y)
    if (p.zDepth <= 0f) return null
    return Offset(p.x, p.y) to p.zDepth
}

private fun hitTolerance(radius: Float): Float = (radius * 0.05f).coerceIn(10f, 18f)

/**
 * Globe：Global Infrastructure Navigator（Android 原生 Compose 渲染）。
 * 默认纹理地球（bundled NASA 资产，逐像素投影 + day/night/cloud），资产缺失/低功耗 → Vector 回退。
 * [quality] 控制纹理质量档（HIGH/BALANCED/LOW）；[cameraOverride] 供证据测试冻结相机。
 */
@Composable
fun VNextGlobe(
    controller: GlobeController,
    regions: List<RegionPresentation>,
    arcingPairs: List<Pair<String, String>>,
    reduceMotion: Boolean = false,
    cameraOverride: GlobeCamera? = null,
    quality: EarthQuality = EarthQuality.HIGH,
) {
    var canvasSize by remember { mutableStateOf(IntSize.Zero) }
    var yawBase by remember { mutableStateOf(0f) }
    val context = LocalContext.current
    val assets = remember(quality) { EarthMaterialAssets.load(context, quality) }
    // A newly composed Overview must not flash a flat vector sphere after Now.
    // Reuse the last truthful texture while its own size-specific frame is rebuilt.
    var renderedFrame by remember(controller) { mutableStateOf(controller.lastTexturedFrame) }
    // This is the state of THIS canvas, never the previous screen's shared controller.
    var localRenderState by remember { mutableStateOf(GlobeRenderState.LOADING) }
    // UI-only photons travel along known dependency arcs; the arcs themselves
    // stay anchored to real world coordinates. 16fps keeps CPU Canvas affordable.
    var signalPhase by remember { mutableStateOf(0f) }
    LaunchedEffect(reduceMotion, arcingPairs.isNotEmpty()) {
        signalPhase = 0f
        if (!reduceMotion && arcingPairs.isNotEmpty()) {
            while (true) {
                delay(64L)
                signalPhase = (signalPhase + .013f) % 1f
            }
        }
    }

    // Idle rotation：先让首张真实纹理稳定进入 TEXTURE_READY，再低频刷新相机。
    // 逐像素球面投影是重任务；如果每 50ms 改 yaw，会持续取消后台渲染，最终只剩 fallback 深色球。
    // 拖拽仍然实时更新 controller.camera；idle 只负责很慢的环境动效，不得牺牲首帧真实性。
    LaunchedEffect(controller.interactive, controller.selectedRegion, reduceMotion) {
        if (!controller.interactive || controller.selectedRegion != null || reduceMotion) return@LaunchedEffect
        while (true) {
            while (controller.renderState != GlobeRenderState.TEXTURE_READY) {
                delay(250)
            }
            delay(IDLE_TEXTURE_REFRESH_MS)
            if (!controller.interactive || controller.selectedRegion != null || reduceMotion) continue
            yawBase = (yawBase + YAW_PER_SEC * (IDLE_TEXTURE_REFRESH_MS / 1000f)) % 360f
        }
    }

    // A *single*, conflated render worker: NEVER restart it on every camera
    // change. The former key-per-drag LaunchedEffect repeatedly canceled CPU
    // projection, so region edges moved while the photographed planet stayed
    // frozen. This worker finishes a fast 144px sphere, then reads the latest
    // camera and drops intermediate requests. On gesture settle it renders the
    // full-quality 512px texture again.
    LaunchedEffect(canvasSize, controller, assets, quality, cameraOverride) {
        snapshotFlow {
            GlobeRenderRequest(
                camera = sampledGlobeCamera(cameraOverride ?: controller.camera, controller.isManipulating),
                manipulating = controller.isManipulating,
                yawBase = yawBase,
            )
        }.distinctUntilChanged().conflate().collect { request ->
            if (canvasSize == IntSize.Zero) {
                localRenderState = GlobeRenderState.LOADING
                controller.renderState = GlobeRenderState.LOADING
                return@collect
            }
            val (center, radius) = globeMetrics(canvasSize, request.camera.zoom)
            controller.renderCenterPx = center
            controller.renderRadiusPx = radius
            if (assets == null || quality == EarthQuality.LOW) {
                localRenderState = GlobeRenderState.FALLBACK
                controller.renderState = GlobeRenderState.FALLBACK
                renderedFrame = null
                controller.lastTexturedFrame = null
                return@collect
            }
            val detailedRect = earthRenderRect(radius, quality)
            val rect = if (request.manipulating) detailedRect.coerceAtMost(DRAG_TEXTURE_MAX_PX)
                       else detailedRect
            val displayCam = request.camera.copy(yawDeg = request.camera.yawDeg + request.yawBase)
            val key = cameraCacheKey(displayCam, rect)
            if (key == renderedFrame?.key) {
                localRenderState = GlobeRenderState.TEXTURE_READY
                controller.renderState = GlobeRenderState.TEXTURE_READY
                return@collect
            }
            localRenderState = GlobeRenderState.LOADING
            controller.renderState = GlobeRenderState.LOADING
            val bmp = try {
                withContext(Dispatchers.Default) {
                    controller.frameMutex.withLock {
                        val startedAt = android.os.SystemClock.elapsedRealtime()
                        val frame = renderEarthBody(
                            assets, rect, center.x.toInt(), center.y.toInt(), radius, displayCam,
                            sunDir = if (BuildConfig.FLAVOR == "preview") R9_REFERENCE_SUN_DIR else SUN_DIR,
                            previewReferenceLift = BuildConfig.FLAVOR == "preview",
                        )
                        if (BuildConfig.FLAVOR == "preview") {
                            android.util.Log.i(
                                "PdigGlobePerf",
                                "textureFrame=READY phase=${if(request.manipulating) "DRAG" else "SETTLED"}" +
                                    " rect=$rect durationMs=${android.os.SystemClock.elapsedRealtime() - startedAt}" +
                                    " yaw=${displayCam.yawDeg.toInt()} zoom=${displayCam.zoom}",
                            )
                        }
                        frame
                    }
                }
            } catch (t: kotlinx.coroutines.CancellationException) {
                throw t
            } catch (t: Throwable) {
                controller.renderError = "${t::class.simpleName}: ${t.message}"
                android.util.Log.e("GlobeRender", "texture earth render failed", t)
                localRenderState = GlobeRenderState.ERROR
                controller.renderState = GlobeRenderState.ERROR
                null
            }
            if (bmp != null) {
                val frame = GlobeRenderedFrame(bmp, key, displayCam)
                renderedFrame = frame
                controller.lastTexturedFrame = frame
                localRenderState = GlobeRenderState.TEXTURE_READY
                controller.renderState = GlobeRenderState.TEXTURE_READY
            } else {
                localRenderState = GlobeRenderState.ERROR
                controller.renderState = GlobeRenderState.ERROR
            }
        }
    }

    // After the last transform update, replace the low-resolution interaction
    // texture with the final HIGH frame. No arbitrary taps or gesture end needed.
    LaunchedEffect(controller.camera, controller.isManipulating) {
        if (!controller.isManipulating) return@LaunchedEffect
        delay(DRAG_COOLDOWN_MS)
        controller.isManipulating = false
        controller.interactive = true
    }

    // 无障碍：Globe 画布声明语义描述；精确探索用 Overview 的 Region List（非视觉替代，任务书 §30）。
    Box(
        Modifier.semantics {
            contentDescription = "全球基础设施导航器（${regions.size} 个地区）；纹理状态=${localRenderState.name}；视角=${controller.camera.yawDeg.toInt()}度；缩放=${(controller.camera.zoom * 100f).toInt()}%；拖动旋转、双指缩放、点击聚焦地区"
        },
    ) {
        Canvas(
            modifier = Modifier
                .fillMaxSize()
                .onSizeChanged { canvasSize = it }
                .testTag(VTestIds.GLOBE_CANVAS)
                .pointerInput(controller) {
                    // One finger = globe rotation; two fingers = actual zoom + pan.
                    // No resize-only illusion: camera transform feeds the texture.
                    detectTransformGestures(panZoomLock = true) { _, pan, zoom, _ ->
                        controller.interactive = false
                        controller.isManipulating = true
                        controller.camera = applyGlobeTransform(controller.camera, pan, zoom)
                    }
                }
                .pointerInput(Unit) {
                    awaitPointerEventScope {
                        while (true) {
                            val event = awaitPointerEvent()
                            if (event.type == PointerEventType.Scroll) {
                                val delta = event.changes.firstOrNull()?.scrollDelta?.y ?: 0f
                                controller.interactive = false
                                val factor = (1f - delta * 0.002f).coerceIn(0.8f, 1.25f)
                                controller.camera = controller.camera.copy(
                                    zoom = (controller.camera.zoom * factor).coerceIn(MIN_ZOOM, MAX_ZOOM),
                                )
                            }
                            if (event.type == PointerEventType.Move && canvasSize != IntSize.Zero) {
                                val (center, radius) = globeMetrics(canvasSize, controller.camera.zoom)
                                val cam = renderedFrame?.camera ?: cameraOverride
                                    ?: controller.camera.copy(yawDeg = controller.camera.yawDeg + yawBase)
                                val pos = event.changes.firstOrNull()?.position ?: continue
                                val hovered = regions.firstNotNullOfOrNull { r ->
                                    anchorScreen(r, cam, center, radius)?.let {
                                        val (anchor, _) = it
                                        val dx = anchor.x - pos.x
                                        val dy = anchor.y - pos.y
                                        if (sqrt(dx * dx + dy * dy) <= hitTolerance(radius)) r to (dx * dx + dy * dy) else null
                                    }
                                }?.first
                                controller.hoveredRegion = hovered
                                if (hovered != null) controller.state = VGlobeState.REGION_HOVER
                            }
                            if (event.type == PointerEventType.Exit) {
                                controller.hoveredRegion = null
                                if (controller.selectedRegion == null) controller.state = VGlobeState.GLOBAL
                            }
                        }
                    }
                }
                .pointerInput(Unit) {
                    detectTapGestures { position ->
                        if (canvasSize == IntSize.Zero) return@detectTapGestures
                        val (center, radius) = globeMetrics(canvasSize, controller.camera.zoom)
                        val cam = renderedFrame?.camera ?: cameraOverride
                            ?: controller.camera.copy(yawDeg = controller.camera.yawDeg + yawBase)
                        val hit = regions
                            .mapNotNull { r ->
                                anchorScreen(r, cam, center, radius)?.let { (pos, _) ->
                                    val d = (pos.x - position.x) * (pos.x - position.x) + (pos.y - position.y) * (pos.y - position.y)
                                    if (d <= hitTolerance(radius) * hitTolerance(radius)) r to d else null
                                }
                            }
                            .minByOrNull { it.second }
                            ?.first
                        if (hit != null) {
                            if (controller.selectedRegion == hit.regionCode) {
                                controller.state = VGlobeState.REGION_DETAIL
                            } else {
                                controller.focusRegion(hit)
                            }
                        } else if (controller.selectedRegion != null) {
                            controller.backToGlobal()
                        }
                    }
                },
        ) {
            val (center, radius) = globeMetrics(size, controller.camera.zoom)
            // Rendered texture and world-space overlays MUST share one camera.
            val cam = renderedFrame?.camera ?: cameraOverride
                ?: controller.camera.copy(yawDeg = controller.camera.yawDeg + yawBase)

            // L1 Atmosphere：外层光晕（不覆盖地球主体）
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(PdigV2Colors.AtmosphereInner.copy(alpha = 0.55f), PdigV2Colors.AtmosphereOuter),
                    center = center,
                    radius = radius * 1.7f,
                ),
                radius = radius * 1.7f,
                center = center,
            )

            // 地球主体：纹理地球（缓存 Bitmap）；LOADING / FALLBACK / ERROR 时绘制
            // 「地球加载材质」（有效 fallback，禁止 near-black empty sphere，brief §10）。
            val bmp = renderedFrame?.bitmap
            if (bmp != null) {
                drawEarthBitmap(bmp, center.x.toInt(), center.y.toInt(), (radius * 2f).toInt())
                // Atmosphere, not an invented dependency edge. Production stays subtle.
                if (BuildConfig.FLAVOR == "preview") {
                    drawCircle(color = Color(0xFF62BAFF).copy(alpha = .17f),
                        radius = radius * 1.050f, center = center,
                        style = Stroke(width = radius * .093f))
                    drawCircle(color = Color(0xFF90D9FF).copy(alpha = .34f),
                        radius = radius * 1.019f, center = center,
                        style = Stroke(width = radius * .038f))
                    drawCircle(color = Color.White.copy(alpha = .49f),
                        radius = radius * 1.002f, center = center,
                        style = Stroke(width = radius * .009f))
                } else {
                    drawCircle(color = Color(0xFF5EB7FF).copy(alpha = .33f),
                        radius = radius * 1.003f, center = center,
                        style = Stroke(width = radius * .018f))
                    drawCircle(color = Color(0xFF8BCCFF).copy(alpha = .15f),
                        radius = radius * 1.033f, center = center,
                        style = Stroke(width = radius * .032f))
                }
            } else {
                drawCircle(
                    brush = Brush.radialGradient(
                        listOf(Color(0xFF83C9FF), Color(0xFF328BDE), Color(0xFF124C9A)),
                        center = Offset(center.x - radius * 0.35f, center.y - radius * 0.35f),
                        radius = radius * 1.4f,
                    ),
                    radius = radius,
                    center = center,
                )
            }

            // World-anchored luminous latitude/longitude grid. It rotates with
            // the photographed continents rather than drifting as a screen HUD.
            val gridColor = if (BuildConfig.FLAVOR == "preview")
                Color(0xFFB8EDFF).copy(alpha = .18f)
                else PdigV2Colors.TextMuted.copy(alpha = .16f)
            for (lat in listOf(-60f, -30f, 0f, 30f, 60f)) {
                drawArcPath(center, radius, cam, latitudeParallelSamples(lat), gridColor, .8f)
            }
            for (lon in -180..150 step 30) {
                drawArcPath(center, radius, cam, longitudeMeridianSamples(lon.toFloat()), gridColor, .8f)
            }

            // 跨区弧线（只有真实跨区关系；绝不装饰性连线）
            for ((aCode, bCode) in arcingPairs) {
                val a = regions.firstOrNull { it.regionCode == aCode } ?: continue
                val b = regions.firstOrNull { it.regionCode == bCode } ?: continue
                val selectedLink = controller.selectedRegion == aCode || controller.selectedRegion == bCode
                val path = greatCircleSamples(
                    a.latitude.toFloat(), a.longitude.toFloat(),
                    b.latitude.toFloat(), b.longitude.toFloat(), 48,
                )
                // 一端在背面：虚线引到球缘（不穿过球体），并在出口补一个圆点。
                val head = project(path.first(), cam, radius, center.x, center.y)
                val tail = project(path.last(), cam, radius, center.x, center.y)
                val behindOneEnd = (head.zDepth > 0f) != (tail.zDepth > 0f)
                val dash = if (behindOneEnd) {
                    PathEffect.dashPathEffect(floatArrayOf(9f, 7f))
                } else {
                    null
                }
                // Light reference: two-pass glow for genuinely recorded cross-region edges.
                // The edge list is unchanged; ornamental paths are never misrepresented as facts.
                drawArcPath(
                    center, radius, cam, path,
                    Color(0xFF329BEE).copy(alpha = if (selectedLink) 0.32f else 0.19f),
                    widthPx = if (selectedLink) 7f else 5f,
                    dash = dash,
                )
                drawArcPath(
                    center, radius, cam, path,
                    if (selectedLink) Color(0xFFFFC65B) else Color(0xFFBDEBFF),
                    widthPx = if (selectedLink) 2.6f else 2.0f,
                    dash = dash,
                )
                if (behindOneEnd) {
                    val hidden = if (head.zDepth > 0f) tail else head
                    val hx = hidden.x - center.x
                    val hy = hidden.y - center.y
                    val hlen = kotlin.math.hypot(hx, hy).coerceAtLeast(1f)
                    drawCircle(
                        Color(0xFF329BEE),
                        radius = 2.6f,
                        center = Offset(center.x + hx / hlen * radius, center.y + hy / hlen * radius),
                    )
                }
                if (BuildConfig.FLAVOR == "preview") {
                    // Fixed geography, moving LIGHT: no arbitrary independent screen
                    // coordinates. Trail is drawn only on visible actual relations.
                    val edgeOrdinal = arcingPairs.indexOf(aCode to bCode).coerceAtLeast(0)
                    val phase = (signalPhase + edgeOrdinal * .23f) % 1f
                    val sample = (phase * (path.size - 1)).toInt().coerceIn(0, path.lastIndex)
                    val active = project(path[sample], cam, radius, center.x, center.y)
                    if (active.zDepth > .07f) {
                        val pt = Offset(active.x, active.y)
                        drawCircle(Color(0xFF33A9FF).copy(alpha = .20f),
                            radius = radius * .075f, center = pt)
                        drawCircle(Color(0xFFBCEBFF).copy(alpha = .53f),
                            radius = radius * .028f, center = pt)
                        drawCircle(Color.White.copy(alpha = .98f),
                            radius = radius * .011f, center = pt)
                    }
                }
            }

            // 地区锚点（悬浮/选中时高亮 + 光环）
            for (r in regions) {
                val projected = anchorScreen(r, cam, center, radius) ?: continue
                val depth = projected.second
                val isSelected = controller.selectedRegion == r.regionCode
                val isHovered = controller.hoveredRegion?.regionCode == r.regionCode
                val anchorR = radius * (0.02f + 0.012f * depth) * (if (isSelected) 1.6f else 1f)
                drawCircle(
                    color = Color(0xFF5AC0FF).copy(alpha = 0.31f),
                    radius = anchorR * 2.3f,
                    center = projected.first,
                )
                drawCircle(
                    color = if (isSelected || isHovered) PdigV2Colors.RegionNodeHi else Color(0xFF288AF4),
                    radius = anchorR,
                    center = projected.first,
                )
                drawCircle(
                    color = Color.White.copy(alpha = 0.93f),
                    radius = anchorR * 0.34f,
                    center = projected.first,
                )
                if (isSelected || isHovered) {
                    drawCircle(
                        color = PdigV2Colors.PrimaryBright.copy(alpha = 0.45f),
                        radius = anchorR * 2.1f,
                        center = projected.first,
                    )
                }
            }
        }
    }
}

/** Project an arc only onto the front hemisphere with the displayed camera. */
private fun androidx.compose.ui.graphics.drawscope.DrawScope.drawArcPath(
    center: Offset,
    radius: Float,
    cam: GlobeCamera,
    path: List<Vec3>,
    color: Color,
    widthPx: Float = 1.2f,
    dash: PathEffect? = null,
) {
    if (path.size < 2) return
    var prev = project(path[0], cam, radius, center.x, center.y)
    for (point in path.drop(1)) {
        val cur = project(point, cam, radius, center.x, center.y)
        val clipped = clipFrontHemisphereSegment(prev, cur)
        if (clipped != null) {
            val alpha = (maxOf(prev.zDepth, cur.zDepth).coerceIn(0f, 1f) * .84f + .16f)
            drawLine(
                color = color.copy(alpha = color.alpha * alpha),
                start = Offset(clipped.first.x, clipped.first.y),
                end = Offset(clipped.second.x, clipped.second.y),
                strokeWidth = widthPx,
                pathEffect = dash,
            )
        }
        prev = cur
    }
}
