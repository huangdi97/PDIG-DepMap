/**
 * Living Earth —— Now / 总览的全球基础设施导航面。
 *
 * 纪律：
 * - 地球只展示「已确认 RegionFact 聚合出来的地区」，没有数据的地区不画锚点（禁止伪造节点）。
 * - 锚点用与 GPU 完全相同的矩阵投影；背面锚点隐藏（不能穿透球体）。
 * - 地球不是唯一入口：Region List 与锚点操作等价，键盘可达，屏幕阅读器可读。
 * - 自转 0.6°/s（DESIGN_TOKENS globe.idleRotationDegPerSec），交互时暂停，可手动暂停/重置，
 *   prefers-reduced-motion 时不自转。
 * - STATUS 状态机必须诚实：DEGRADED / UNSUPPORTED 不得显示成 TEXTURE_READY。
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { RegionAggregate } from '../runtime/protocol.ts'
import { EarthRenderer, type EarthFrame, type EarthStatus } from './earth-renderer.ts'
import { cameraForRegion, clamp } from './globe-math.ts'
import '../styles/earth.css'

/**
 * 地区展示坐标（仅 presentation，不构成 RegionFact）。
 * 只包含 IA 声明支持的地区；其它 territory 仍出现在 Region List 中，但不画锚点。
 */
const REGION_COORDS: Record<string, { lat: number; lon: number }> = {
  CN: { lat: 35.0, lon: 104.0 },
  HK: { lat: 22.3, lon: 114.2 },
  MO: { lat: 22.2, lon: 113.5 },
  GB: { lat: 54.0, lon: -2.0 },
  US: { lat: 39.5, lon: -98.35 },
  SG: { lat: 1.35, lon: 103.82 },
}

const IDLE_DEG_PER_SEC = 0.6
const FLY_MS = 620

export interface EarthViewProps {
  regions: RegionAggregate[]
  selectedRegion: string | null
  onSelectRegion: (territory: string | null) => void
  /** 视觉高度；默认按容器宽度给出稳定的 4:3 舞台。 */
  height?: number
  /** vault 内 PresentationProfile 的初值（自转暂停偏好）。 */
  defaultPaused?: boolean
  /** 用户切换暂停时上报，用于写回 vault（不写 localStorage）。 */
  onPauseChange?: (paused: boolean) => void
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

export function EarthView({
  regions,
  selectedRegion,
  onSelectRegion,
  height = 460,
  defaultPaused = false,
  onPauseChange,
}: EarthViewProps): ReactNode {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const rendererRef = useRef<EarthRenderer | null>(null)
  const frameRef = useRef<EarthFrame>({ yawDeg: 0, pitchDeg: 0, zoom: 1 })
  const anchorRefs = useRef(new Map<string, HTMLButtonElement>())
  const [status, setStatus] = useState<EarthStatus>('LOADING')
  const [paused, setPaused] = useState(defaultPaused)

  // vault 里的展示偏好可能在解锁后异步到达：到达时同步一次（用户点击后会再次写回）。
  useEffect(() => {
    setPaused(defaultPaused)
  }, [defaultPaused])
  const [dragging, setDragging] = useState(false)
  const pausedRef = useRef(false)
  /** 暂停状态下仍需重绘一次的场景（reset / resize / 恢复上下文）。 */
  const dirtyRef = useRef(true)
  const pointerRef = useRef<{ id: number; x: number; y: number } | null>(null)
  const flyRef = useRef<{
    fromYaw: number
    fromPitch: number
    toYaw: number
    toPitch: number
    startedAt: number
  } | null>(null)
  const reducedMotion = usePrefersReducedMotion()

  pausedRef.current = paused || reducedMotion

  const drawableRegions = useMemo(
    () => regions.filter((region) => REGION_COORDS[region.territoryCode] !== undefined),
    [regions],
  )

  // 初始化 / 销毁渲染器
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const renderer = new EarthRenderer(canvas, {
      textureBase: `${import.meta.env.BASE_URL}earth/`,
    })
    rendererRef.current = renderer
    const off = renderer.onStatus(setStatus)
    let disposed = false
    void renderer
      .init()
      .then(() => {
        if (!disposed) renderer.resize()
      })
      .catch((error: unknown) => {
        // 任何初始化异常都不能伪装成"浏览器不支持"：先记录真实原因，再降级。
        console.error('[earth] init failed', error)
        if (!disposed) setStatus('UNSUPPORTED')
      })

    const onLost = (event: Event): void => {
      event.preventDefault()
      renderer.markContextLost()
    }
    const onRestored = (): void => {
      setStatus('LOADING')
      void renderer.init().then(() => {
        dirtyRef.current = true
        renderer.resize()
      })
    }
    canvas.addEventListener('webglcontextlost', onLost)
    canvas.addEventListener('webglcontextrestored', onRestored)

    const observer = new ResizeObserver(() => {
      dirtyRef.current = true
      renderer.resize()
    })
    observer.observe(canvas)

    return () => {
      disposed = true
      off()
      observer.disconnect()
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      renderer.dispose()
      rendererRef.current = null
    }
  }, [])

  // Escape 必须在整个地球容器内生效（焦点可能在 Region List 的按钮上）。
  useEffect(() => {
    if (selectedRegion === null) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onSelectRegion(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedRegion, onSelectRegion])

  // 选择地区 → flyTo
  useEffect(() => {
    if (selectedRegion === null) return
    const coords = REGION_COORDS[selectedRegion]
    if (!coords) return
    const target = cameraForRegion(coords.lat, coords.lon)
    const current = frameRef.current
    // 取最短角差，避免绕远路
    let deltaYaw = ((target.yaw - current.yawDeg + 540) % 360) - 180
    if (reducedMotion) {
      frameRef.current = { ...current, yawDeg: current.yawDeg + deltaYaw, pitchDeg: target.pitch }
      dirtyRef.current = true
      return
    }
    flyRef.current = {
      fromYaw: current.yawDeg,
      fromPitch: current.pitchDeg,
      toYaw: current.yawDeg + deltaYaw,
      toPitch: target.pitch,
      startedAt: performance.now(),
    }
    void deltaYaw
  }, [selectedRegion, reducedMotion])

  // 渲染循环
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    let elapsed = 0
    const tick = (now: number): void => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(now - last, 64)
      last = now
      const renderer = rendererRef.current
      if (!renderer) return
      // 暂停时冻结时间轴：否则云层会继续漂移，"暂停"就不是真的静止。
      if (!pausedRef.current && pointerRef.current === null) elapsed += dt
      const frame = frameRef.current

      const fly = flyRef.current
      const interacting = pointerRef.current !== null
      const animate = !pausedRef.current || fly !== null || interacting
      const needFrame = animate || dirtyRef.current
      if (fly) {
        const t = clamp((now - fly.startedAt) / FLY_MS, 0, 1)
        const e = easeInOutCubic(t)
        frame.yawDeg = fly.fromYaw + (fly.toYaw - fly.fromYaw) * e
        frame.pitchDeg = fly.fromPitch + (fly.toPitch - fly.fromPitch) * e
        if (t >= 1) flyRef.current = null
      } else if (animate && !pausedRef.current && !interacting) {
        frame.yawDeg = (frame.yawDeg + (IDLE_DEG_PER_SEC * dt) / 1000) % 360
      }

      // 完全静止时不再重绘：暂停必须是真正的静止帧（而不是"同一画面重画一次"）。
      if (!needFrame) return
      dirtyRef.current = false
      renderer.draw(frame, elapsed)
      updateAnchors(renderer, frame, drawableRegions, anchorRefs.current)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [drawableRegions])

  // 页面隐藏时暂停
  useEffect(() => {
    const onVisibility = (): void => {
      if (document.visibilityState === 'hidden') setPaused(true)
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  const onPointerDown = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    pointerRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
    setDragging(true)
  }, [])

  const onPointerMove = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    const pointer = pointerRef.current
    if (pointer === null || pointer.id !== event.pointerId) return
    const dx = event.clientX - pointer.x
    const dy = event.clientY - pointer.y
    pointer.x = event.clientX
    pointer.y = event.clientY
    const frame = frameRef.current
    frame.yawDeg -= dx * 0.25
    frame.pitchDeg = clamp(frame.pitchDeg - dy * 0.2, -60, 60)
  }, [])

  const endDrag = useCallback(() => {
    pointerRef.current = null
    setDragging(false)
  }, [])

  const onWheel = useCallback((event: React.WheelEvent<HTMLCanvasElement>) => {
    event.preventDefault()
    const frame = frameRef.current
    frame.zoom = clamp(frame.zoom - event.deltaY * 0.0015, 0.7, 1.9)
  }, [])

  const reset = useCallback(() => {
    frameRef.current = { yawDeg: 0, pitchDeg: 0, zoom: 1 }
    flyRef.current = null
    dirtyRef.current = true
    onSelectRegion(null)
  }, [onSelectRegion])

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'Escape') {
        onSelectRegion(null)
        return
      }
      const step = event.shiftKey ? 12 : 4
      const frame = frameRef.current
      if (event.key === 'ArrowLeft') frame.yawDeg -= step
      else if (event.key === 'ArrowRight') frame.yawDeg += step
      else if (event.key === 'ArrowUp') frame.pitchDeg = clamp(frame.pitchDeg + step, -60, 60)
      else if (event.key === 'ArrowDown') frame.pitchDeg = clamp(frame.pitchDeg - step, -60, 60)
      else return
      event.preventDefault()
    },
    [onSelectRegion],
  )

  const statusLabel: Record<EarthStatus, string> = {
    LOADING: '地球纹理加载中',
    TEXTURE_READY: '真实地球纹理',
    DEGRADED: '纹理不可用，使用简化球体',
    FALLBACK: '降级显示',
    UNSUPPORTED: '此浏览器不支持 WebGL2',
    CONTEXT_LOST: 'GPU 上下文丢失，正在恢复',
  }
  // 只有真的在地球上绘制时才有锚点位置；UNSUPPORTED 时不得把标签放在"看不见的球"上。
  const gpuReady = status === 'TEXTURE_READY' || status === 'DEGRADED'

  return (
    <div className="earth" data-testid="earth">
      <div
        className={`earth-stage ${dragging ? 'dragging' : ''}`}
        style={{ height }}
        onKeyDown={onKeyDown}
        tabIndex={0}
        role="group"
        aria-label="全球基础设施地球；可用方向键旋转，Tab 进入地区列表"
      >
        <canvas
          ref={canvasRef}
          className="earth-canvas"
          data-testid="earth-canvas"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onWheel={onWheel}
          aria-hidden="true"
        />
        {status !== 'TEXTURE_READY' ? (
          <div className={`earth-status earth-status-${status.toLowerCase()}`} role="status">
            {statusLabel[status]}
          </div>
        ) : null}
        {reducedMotion ? (
          <p className="earth-reduced-note" data-testid="earth-reduced-motion" role="status">
            已按系统设置减少动态效果：地球不会自动旋转。
          </p>
        ) : null}
        <div className="earth-anchors">
          {gpuReady
            ? drawableRegions.map((region) => (
                <button
                  key={region.territoryCode}
                  type="button"
                  className={`earth-anchor ${selectedRegion === region.territoryCode ? 'active' : ''}`}
                  data-testid={`earth-anchor-${region.territoryCode}`}
                  ref={(el) => {
                    if (el) anchorRefs.current.set(region.territoryCode, el)
                    else anchorRefs.current.delete(region.territoryCode)
                  }}
                  onClick={() => onSelectRegion(region.territoryCode)}
                  aria-current={selectedRegion === region.territoryCode ? 'true' : undefined}
                  aria-label={`${region.label}，${region.objectCount} 个对象${region.attentionCount > 0 ? `，${region.attentionCount} 项需要关注` : ''}`}
                  data-region={region.territoryCode}
                >
                  <span className="earth-anchor-dot" aria-hidden="true" />
                  <span className="earth-anchor-label">
                    {region.label}
                    <em>{region.objectCount}</em>
                  </span>
                </button>
              ))
            : null}
        </div>
        <div className="earth-controls">
          <button
            type="button"
            onClick={() => {
              const next = !paused
              setPaused(next)
              onPauseChange?.(next)
            }}
            aria-pressed={paused}
          >
            {paused ? '继续自转' : '暂停自转'}
          </button>
          <button type="button" onClick={reset}>
            回到全球
          </button>
        </div>
      </div>

      <div className="earth-region-list" data-testid="region-list">
        <h3>地区</h3>
        {regions.length === 0 ? (
          <p className="earth-empty">
            还没有确认的地区事实。地区只会来自已确认的 RegionFact —— 未记录不代表现实中不存在。
          </p>
        ) : (
          <ul>
            {regions.map((region) => (
              <li key={region.territoryCode}>
                <button
                  type="button"
                  className={selectedRegion === region.territoryCode ? 'active' : ''}
                  onClick={() => onSelectRegion(region.territoryCode)}
                  data-region={region.territoryCode}
                  aria-current={selectedRegion === region.territoryCode ? 'true' : undefined}
                >
                  <span>{region.label}</span>
                  <span className="earth-region-count">
                    {region.objectCount} 个对象
                    {region.attentionCount > 0 ? ` · ${region.attentionCount} 需关注` : ''}
                    {region.needsReviewCount > 0 ? ` · ${region.needsReviewCount} 待复核` : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="earth-legend">
          锚点数量等于该地区已确认对象的数量；没有地区事实的对象不会出现在地球上。
        </p>
      </div>
    </div>
  )
}

function updateAnchors(
  renderer: EarthRenderer,
  frame: EarthFrame,
  regions: RegionAggregate[],
  anchors: Map<string, HTMLButtonElement>,
): void {
  const canvas = renderer.canvas
  const scale = canvas.width === 0 ? 1 : canvas.clientWidth / canvas.width
  const stageWidth = canvas.clientWidth
  const stageHeight = canvas.clientHeight
  for (const region of regions) {
    const el = anchors.get(region.territoryCode)
    if (!el) continue
    const coords = REGION_COORDS[region.territoryCode]
    if (!coords) {
      el.style.visibility = 'hidden'
      el.style.pointerEvents = 'none'
      continue
    }
    const point = renderer.project(coords.lat, coords.lon, frame)
    const x = point.x * scale
    const y = point.y * scale
    // 半宽/半高：标签必须完整落在舞台内，否则会被裁切（也就无法阅读）。
    const halfWidth = el.offsetWidth / 2
    const halfHeight = el.offsetHeight / 2
    const insideStage =
      x - halfWidth >= 0 &&
      x + halfWidth <= stageWidth &&
      y - halfHeight >= 0 &&
      y + halfHeight <= stageHeight
    const visible = point.facing && insideStage
    // 不可见时必须真正隐藏（visibility）：0 透明的标签仍会占据视口并造成横向溢出。
    el.style.visibility = visible ? 'visible' : 'hidden'
    el.style.pointerEvents = visible ? 'auto' : 'none'
    el.style.transform = visible
      ? `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`
      : 'translate3d(0px, 0px, 0)'
  }
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = (): void => setReduced(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return reduced
}
