# Web — GPU Earth Rendering

Status: `WEB_GPU_EARTH = IMPLEMENTED + VERIFIED (Chromium, tested)`; cross-GPU/device visual acceptance
`NOT_RUN`.

## 1. Decision record (ADR, short form)

| Question   | Decision                                                                                                                      | Why                                                                                                                                                                                |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Renderer   | Hand-written **WebGL2** (no 3D library)                                                                                       | Zero new dependencies, no CDN, full control of shader honesty and disposal; the native platforms already render Earth with textures, so the browser only needs geometry + shaders. |
| Geometry   | UV sphere, 96 rings × 64 segments, `UNSIGNED_INT` indices                                                                     | Smooth silhouette at the reference sphere size, ~12k triangles, trivial for integrated GPUs.                                                                                       |
| Textures   | Bundled NASA **public-domain** equirectangular PNGs from `spec/ui-vnext/assets/`, copied at build time with a **sha256 gate** | Offline-first (no remote tiles/CDN), licence recorded in `ASSET_MANIFEST.json`, and drift/corruption fails the build (`scripts/sync-earth-assets.mjs`).                            |
| Sun        | **World-fixed** sun direction `(0.62, 0.34, 0.7)`                                                                             | The terminator must stay fixed in space while the globe rotates; a screen-fixed light would be a sticker.                                                                          |
| Atmosphere | Fresnel rim inside the Earth fragment shader                                                                                  | Honest approximation: a rim glow, **not** volumetric scattering. Documented rather than faked.                                                                                     |
| Clouds     | Cloud texture, `uTime`-driven UV drift                                                                                        | Real cloud field from the same asset manifest; animation is frozen when paused (see §4).                                                                                           |
| Fallback   | Texture failure → procedural shaded sphere with `DEGRADED` status; no WebGL2 → `UNSUPPORTED`                                  | Never claim `TEXTURE_READY` without textures.                                                                                                                                      |

## 2. Files

| File                                | Role                                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `web/scripts/sync-earth-assets.mjs` | Verify sha256 against `ASSET_MANIFEST.json`, copy to `web/public/earth/`, write `MANIFEST.json`                     |
| `web/src/earth/globe-math.ts`       | Lat/lon→unit sphere, yaw/pitch rotation, perspective/view matrices, projection, `cameraForRegion`                   |
| `web/src/earth/earth-renderer.ts`   | WebGL2 renderer: sphere + stars, textures, status machine, context-loss hook, disposal                              |
| `web/src/earth/EarthView.tsx`       | React surface: rAF loop, drag/pinch-wheel zoom, idle spin, pause/reset, flyTo, anchors, region list, reduced motion |
| `web/src/styles/earth.css`          | Token-only styling (glass only on floating controls/anchors)                                                        |

## 3. Rendering contract as implemented

- Sphere centre never moves; dragging changes **orientation** only (verified by an E2E assertion that the
  canvas bounding box is unchanged while anchor positions change).
- Equirectangular mapping: `u = (lon + 180) / 360`, `v = (90 − lat) / 180`, lon 0° faces the camera; anchor
  projection reuses the exact same matrices (no drift between labels and continents).
- Day/night: `day = smoothstep(-0.18, 0.34, dot(n, sun))`; night side adds real city lights tinted by the
  `nightCityLight` token; ocean specular is masked to low-luminance (ocean) albedo.
- Cloud blend limited to the day side; opacity from the real cloud texture.
- Anchors are hidden when the surface normal points away from the camera (`z > 0.12`), so labels never
  appear through the back of the globe.
- `devicePixelRatio` capped at 2; canvas re-sized via `ResizeObserver`.

## 4. Motion

| Behaviour      | Implementation                                                                                                                                                                                                                                     |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Idle spin      | 0.6 °/s (DESIGN_TOKENS `globe.idleRotationDegPerSec`)                                                                                                                                                                                              |
| Pause          | stops the spin **and** freezes the cloud time axis; while fully static the loop stops redrawing (byte-identical frames observed locally; CI asserts the stable anchor position instead, because compositor/font settling can change encoded bytes) |
| Drag           | pauses idle spin while the pointer is down                                                                                                                                                                                                         |
| Zoom           | wheel, clamped 0.7–1.9                                                                                                                                                                                                                             |
| Region focus   | flyTo easing over 620 ms (`easeInOutCubic`), shortest angular path                                                                                                                                                                                 |
| Reset          | deterministic camera `(yaw 0, pitch 0, zoom 1)`                                                                                                                                                                                                    |
| Keyboard       | stage is focusable; arrows nudge yaw/pitch; Escape clears region selection globally                                                                                                                                                                |
| Reduced motion | idle spin disabled, flyTo becomes instant, anchor transitions removed                                                                                                                                                                              |
| Page hidden    | auto-pauses; disposing the component releases all GL resources                                                                                                                                                                                     |

## 5. Evidence (Chromium 2026-11-19, system Chrome via `PW_CHANNEL=chrome`)

`web/tests/e2e/earth.spec.ts`:

- `E2E-23` — demo reality renders Earth; status is not `UNSUPPORTED`/`DEGRADED`; anchors exist for the four
  confirmed demo regions (HK/CN/US/GB); after pausing, the visible anchor position is stable over 900 ms,
  and on Chromium **two frames 1.2 s apart differ after resuming** (real rotation); dragging leaves the canvas
  box unchanged but moves the HK anchor; the Region List opens the same region summary; Escape clears it.
- `E2E-24` — empty reality: no anchors, region list states that no region facts are confirmed.

Screenshots for the visual matrix are produced by `visual.spec.ts` (`web/artifacts/visual/`), which passes
with the Earth present. No human visual acceptance is claimed (`HUMAN_VISUAL_ACCEPTED = NOT_RUN`).

## 6. Known limitations

- Not verified on a real low-end GPU, Safari/Firefox hardware paths, or a device without WebGL2 (the
  `UNSUPPORTED` path is implemented but only unit-level reasoning backs it here).
- Atmosphere is a rim, not volumetric; no terrain displacement, no cloud shadows.
- `FALLBACK` (non-GPU honest 2D sphere) is defined in the status machine but no 2D renderer is shipped —
  unsupported browsers currently see the `UNSUPPORTED` status with the region list still fully usable.
- Only the six IA-supported territories have anchor coordinates; other territories appear in the Region
  List without an anchor (documented in the component).

---

## Round 3 — vector Earth (2026-12-05)

The photographic globe (albedo + night lights + clouds + specular) was replaced with the **vector/schematic**
look that matches the ui-vnext design target (`vector-Earth globe · deep-space · calm`):

| Aspect     | Now                                                                                                                                                                                           |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Surface    | one flat deep-slate colour (`--ocean-base #0d1620`), no photo sampling                                                                                                                        |
| Land       | one flat colour (`--land-base #1b2b36`) from a **land mask derived at load**: albedo decoded to a 1024×512 canvas, classified blue-dominant = ocean, then a 3×3 majority vote removes speckle |
| Coastline  | fragment-shader hairline from a 1.5-texel mask difference (`--land-highlight #2f4756`)                                                                                                        |
| Graticule  | 15° lat/lon hairlines, longitude weight scaled by cos(lat) so poles do not stack                                                                                                              |
| Light      | 0.88 ambient + 0.12 soft terminator (world-fixed sun), no specular, no clouds                                                                                                                 |
| Atmosphere | single fresnel hairline at 0.5 strength, no bloom                                                                                                                                             |
| Stars      | `--star` dimmed to `#2e3a52`                                                                                                                                                                  |

Measured on the bundled albedo: land ratio **0.253** (sanity band 0.2–0.45; an inverted mask would be ≈0.75),
so the mask is neither empty nor flipped.

Verification after the change: `typecheck` PASS · Playwright earth.spec — chromium 2/2, firefox 2/2,
webkit 2/2 · full chromium suite **31/31 PASS** · `npm run build` PASS.

Interactions are untouched: 0.6 °/s spin, pause (freezes orientation, stops redrawing), drag = orientation,
wheel = camera distance, flyTo 620 ms, reset, arrows/Escape, reduced motion, visibility pause, GL disposal.
