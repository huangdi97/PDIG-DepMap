/**
 * WorldHero —— Now / 总览的全球基础设施英雄区。
 *
 * 设计来源：Android R17「frameless world」浅色英雄区（无边框卡片 + 大地球图 +
 * 地区胶囊 + 右上角缩放/复位控件）。
 *
 * 纪律：
 * - 这是一张**预渲染的球体图**（web/public/earth/globe-sphere-1024.png，由 scripts/render-globe.py
 *   离线从等距圆柱贴图烘焙），没有 canvas、没有 WebGL、没有自转，也没有「加载中 / 不支持 / 暂停自转」
 *   这类状态文案。球是画好的静态贴图，不是运行时渲染。
 * - 胶囊只来自已确认的 RegionFact 聚合：没有地区事实的对象不会出现在图上（禁止伪造节点）。
 * - 经纬度只用于**球面正交投影到图片上的百分比坐标**，属于 presentation，不构成新的地区事实。
 * - 地区列表与胶囊等价：键盘可达、屏幕阅读器可读，胶囊不是唯一入口。
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import type { RegionAggregate } from '../runtime/protocol.ts'
import '../styles/earth.css'

/**
 * 地区展示坐标（仅 presentation，不构成 RegionFact）。
 * 只包含 IA 声明支持的地区；其它 territory 仍出现在地区列表里，但不画胶囊。
 */
const REGION_COORDS: Record<string, { lat: number; lon: number }> = {
  CN: { lat: 35.0, lon: 104.0 },
  HK: { lat: 22.3, lon: 114.2 },
  MO: { lat: 22.2, lon: 113.5 },
  GB: { lat: 54.0, lon: -2.0 },
  US: { lat: 39.5, lon: -98.35 },
  SG: { lat: 1.35, lon: 103.82 },
}

/** 地区旗帜是展示词，不是数据（Android R9 regionFlag 的等价物）。 */
const REGION_FLAG: Record<string, string> = {
  CN: '🇨🇳',
  HK: '🇭🇰',
  MO: '🇲🇴',
  GB: '🇬🇧',
  US: '🇺🇸',
  SG: '🇸🇬',
}

const ZOOM_STEP = 1.2
const ZOOM_MIN = 1
const ZOOM_MAX = 2.4

/** 烘焙球体时的视点（与 scripts/render-globe.py 的 CENTER_* 保持一致）。 */
const GLOBE_CENTER = { lat: 22, lon: 104 }

/**
 * 球面正交投影：经纬度 → 球体图上的百分比坐标。
 * `visible=false` 表示该点在地球背面（不画胶囊，避免把标签贴在看不见的球面上）。
 */
function project(lat: number, lon: number): { x: number; y: number; visible: boolean } {
  const lat0 = (GLOBE_CENTER.lat * Math.PI) / 180
  const phi = (lat * Math.PI) / 180
  const dLon = ((lon - GLOBE_CENTER.lon) * Math.PI) / 180
  const x = Math.cos(phi) * Math.sin(dLon)
  const y = Math.sin(phi) * Math.cos(lat0) - Math.cos(phi) * Math.sin(lat0) * Math.cos(dLon)
  const z = Math.sin(phi) * Math.sin(lat0) + Math.cos(phi) * Math.cos(lat0) * Math.cos(dLon)
  // 球体只占画布 90%（着色器 rPx = 0.45 * 边长），标签按同一半径缩放
  return { x: 50 + x * 45, y: 50 - y * 45, visible: z > 0.04 }
}

export interface RegionLink {
  from: string
  to: string
  count: number
  relationKinds: string[]
}

export interface WorldHeroProps {
  regions: RegionAggregate[]
  /** 跨地区已确认关系（两个端点都必须有已确认地区事实）。只用于画连线。 */
  links?: RegionLink[]
  selectedRegion: string | null
  onSelectRegion: (territory: string | null) => void
}

export function WorldHero({
  regions,
  links = [],
  selectedRegion,
  onSelectRegion,
}: WorldHeroProps): ReactNode {
  const [zoom, setZoom] = useState(1)

  const placedRegions = useMemo(
    () =>
      regions.filter(
        (region) => region.objectCount > 0 && REGION_COORDS[region.territoryCode] !== undefined,
      ),
    [regions],
  )

  /**
   * 连线。三种情况都必须诚实：
   * - 两端都在正面 → 实线弧；
   * - 一端在背面 → **虚线**从正面那一端引到球缘（不穿过球体），并用小圆点标出"何处在背面"；
   * - 两端都在背面 → 这张视角里根本不存在，不画（不能凭空造一条线）。
   * 曲线向外鼓出（控制点从中点往球心反方向推），避免所有线挤在球心。
   */
  const arcs = useMemo(() => {
    const limb = (point: { x: number; y: number }): { x: number; y: number } => {
      const dx = point.x - 50
      const dy = point.y - 50
      const length = Math.hypot(dx, dy) || 1
      return { x: 50 + (dx / length) * 45, y: 50 + (dy / length) * 45 }
    }
    return links
      .map((link) => {
        const a = REGION_COORDS[link.from]
        const b = REGION_COORDS[link.to]
        if (!a || !b) return null
        const pa = project(a.lat, a.lon)
        const pb = project(b.lat, b.lon)
        if (!pa.visible && !pb.visible) return null
        const behind = !pa.visible || !pb.visible
        const start = pa.visible ? pa : limb(pa)
        const end = pb.visible ? pb : limb(pb)
        const mx = (start.x + end.x) / 2
        const my = (start.y + end.y) / 2
        const dx = mx - 50
        const dy = my - 50
        const length = Math.hypot(dx, dy) || 1
        const bulge = behind ? Math.min(6, 1 + link.count) : Math.min(16, 2.2 + link.count * 1.6)
        const behindCode = !pa.visible ? link.from : link.to
        return {
          key: `${link.from}-${link.to}`,
          d: `M ${start.x} ${start.y} Q ${mx + (dx / length) * bulge} ${my + (dy / length) * bulge} ${end.x} ${end.y}`,
          behind,
          marker: behind ? end : null,
          count: link.count,
          label: `${link.from} ↔ ${link.to}：${link.count} 条已确认关系（${link.relationKinds.join(
            '、',
          )}）${behind ? `；${behindCode} 位于背面，虚线指向球缘` : ''}`,
        }
      })
      .filter((arc): arc is NonNullable<typeof arc> => arc !== null)
  }, [links])

  /**
   * 胶囊避让：香港(114.2E/22.3N) 与澳门(113.5E/22.2N) 在球上几乎同一位置，
   * 不做避让就会互相遮挡（点 HK 实际点到 MO）。这里按"先来先占、冲突就往下挪"排布。
   */
  const pillLayout = useMemo(() => {
    const layout = new Map<string, { x: number; y: number; visible: boolean }>()
    const taken: Array<{ x: number; y: number }> = []
    for (const region of placedRegions) {
      const coords = REGION_COORDS[region.territoryCode]
      if (!coords) continue
      const point = project(coords.lat, coords.lon)
      if (!point.visible) {
        layout.set(region.territoryCode, point)
        continue
      }
      const x = point.x
      let y = point.y
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const clash = taken.some((other) => Math.abs(other.x - x) < 14 && Math.abs(other.y - y) < 7)
        if (!clash) break
        y = Math.min(92, y + 7)
      }
      taken.push({ x, y })
      layout.set(region.territoryCode, { x, y, visible: true })
    }
    return layout
  }, [placedRegions])
  // Escape 逐级回退：清除地区视角（抽屉本身也响应 Escape）。
  useEffect(() => {
    if (selectedRegion === null) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onSelectRegion(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedRegion, onSelectRegion])

  const zoomBy = useCallback((factor: number) => {
    setZoom((current) =>
      Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Number((current * factor).toFixed(3)))),
    )
  }, [])

  const reset = useCallback(() => {
    setZoom(1)
    onSelectRegion(null)
  }, [onSelectRegion])

  const layerStyle = {
    '--world-zoom': zoom,
    '--world-pill-scale': 1 / zoom,
  } as CSSProperties

  return (
    <div className="world" data-testid="earth" data-zoom={zoom}>
      <div className="world-head">
        <div className="world-heading">
          <h2 className="world-title">你的全球数字基础设施</h2>
          <p className="world-subtitle">
            {regions.length === 0
              ? '尚无已记录地区'
              : `连接 ${regions.length} 个地区 · 轻触地球探索`}
          </p>
        </div>
        <div className="world-controls">
          <button
            type="button"
            className="world-control"
            onClick={() => zoomBy(ZOOM_STEP)}
            aria-label="放大地球"
            data-testid="earth-zoom-in"
          >
            +
          </button>
          <button
            type="button"
            className="world-control"
            onClick={() => zoomBy(1 / ZOOM_STEP)}
            aria-label="缩小地球"
            data-testid="earth-zoom-out"
          >
            −
          </button>
          <button
            type="button"
            className="world-control"
            onClick={reset}
            aria-label="复位地球"
            data-testid="earth-reset"
          >
            ↻
          </button>
        </div>
      </div>

      <div className="world-stage">
        <div className="world-layer" style={layerStyle} aria-hidden={placedRegions.length === 0}>
          <img
            className="world-globe"
            data-testid="earth-map"
            src={`${import.meta.env.BASE_URL}earth/globe-sphere-1024.png`}
            alt="预渲染的地球球体；地区胶囊标出已确认的地区事实"
            width={1024}
            height={1024}
            draggable={false}
          />
          {arcs.length > 0 ? (
            <svg
              className="world-links"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              role="img"
              aria-label={`${arcs.length} 条跨地区已确认关系`}
              data-testid="earth-links"
            >
              {arcs.map((arc) => (
                <g key={arc.key} data-testid={`earth-link-${arc.key}`}>
                  <title>{arc.label}</title>
                  <path
                    className={`world-link ${arc.behind ? 'world-link-behind' : ''}`}
                    d={arc.d}
                  />
                  <path
                    className={`world-link world-link-core ${arc.behind ? 'world-link-behind' : ''}`}
                    d={arc.d}
                  />
                  {arc.marker ? (
                    <circle
                      className="world-link-rim"
                      cx={arc.marker.x}
                      cy={arc.marker.y}
                      r={1.2}
                      data-testid={`earth-link-rim-${arc.key}`}
                    />
                  ) : null}
                </g>
              ))}
            </svg>
          ) : null}
          {placedRegions.map((region) => {
            const coords = REGION_COORDS[region.territoryCode]
            if (!coords) return null
            const point = pillLayout.get(region.territoryCode) ?? project(coords.lat, coords.lon)
            const selected = selectedRegion === region.territoryCode
            return (
              <button
                key={region.territoryCode}
                type="button"
                className={`world-pill ${selected ? 'active' : ''} ${point.visible ? '' : 'behind'}`}
                data-testid={`earth-anchor-${region.territoryCode}`}
                data-region={region.territoryCode}
                data-visible={point.visible ? 'true' : 'false'}
                style={{
                  left: `clamp(64px, ${point.x}%, calc(100% - 64px))`,
                  top: `clamp(30px, ${point.y}%, calc(100% - 30px))`,
                }}
                hidden={!point.visible}
                aria-current={selected ? 'true' : undefined}
                aria-label={`${region.label}，${region.objectCount} 个已确认对象${
                  region.attentionCount > 0 ? `，${region.attentionCount} 项需要关注` : ''
                }`}
                onClick={() => onSelectRegion(region.territoryCode)}
              >
                <span className="world-pill-flag" aria-hidden="true">
                  {REGION_FLAG[region.territoryCode] ?? '🌐'}
                </span>
                <span className="world-pill-label">{region.label}</span>
                <span className="world-pill-count">{region.objectCount}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="world-region-list" data-testid="region-list">
        <h3>地区</h3>
        {regions.length === 0 ? (
          <p className="world-empty">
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
                  <span className="world-region-count">
                    {region.objectCount} 个对象
                    {region.attentionCount > 0 ? ` · ${region.attentionCount} 需关注` : ''}
                    {region.needsReviewCount > 0 ? ` · ${region.needsReviewCount} 待复核` : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="world-legend">
          胶囊数量等于该地区已确认对象的数量；没有地区事实的对象不会出现在地球上。
        </p>
      </div>
    </div>
  )
}
