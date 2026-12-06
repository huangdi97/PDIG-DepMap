/**
 * WorldHero —— Now / 总览的全球基础设施英雄区。
 *
 * 设计来源：Android R17「frameless world」浅色英雄区（无边框卡片 + 大地球图 +
 * 地区胶囊 + 右上角缩放/复位控件）。
 *
 * 纪律：
 * - 这是一张**静态等距圆柱贴图**（web/public/earth/earth_albedo_2048.png），
 *   没有 canvas、没有 WebGL、没有自转，也没有「加载中 / 不支持 / 暂停自转」这类状态文案。
 * - 胶囊只来自已确认的 RegionFact 聚合：没有地区事实的对象不会出现在图上（禁止伪造节点）。
 * - 经纬度只用于**投影到图片上的归一化坐标**，属于 presentation，不构成新的地区事实。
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

/** 等距圆柱投影：经纬度 → 贴图上的归一化百分比坐标。 */
function project(lat: number, lon: number): { x: number; y: number } {
  return { x: ((lon + 180) / 360) * 100, y: ((90 - lat) / 180) * 100 }
}

export interface WorldHeroProps {
  regions: RegionAggregate[]
  selectedRegion: string | null
  onSelectRegion: (territory: string | null) => void
}

export function WorldHero({ regions, selectedRegion, onSelectRegion }: WorldHeroProps): ReactNode {
  const [zoom, setZoom] = useState(1)

  const placedRegions = useMemo(
    () =>
      regions.filter(
        (region) => region.objectCount > 0 && REGION_COORDS[region.territoryCode] !== undefined,
      ),
    [regions],
  )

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
            className="world-map"
            data-testid="earth-map"
            src={`${import.meta.env.BASE_URL}earth/earth_albedo_2048.png`}
            alt="等距圆柱投影的世界地图；地区胶囊标出已确认的地区事实"
            width={2048}
            height={1024}
            draggable={false}
          />
          {placedRegions.map((region) => {
            const coords = REGION_COORDS[region.territoryCode]
            if (!coords) return null
            const point = project(coords.lat, coords.lon)
            const selected = selectedRegion === region.territoryCode
            return (
              <button
                key={region.territoryCode}
                type="button"
                className={`world-pill ${selected ? 'active' : ''}`}
                data-testid={`earth-anchor-${region.territoryCode}`}
                data-region={region.territoryCode}
                style={{
                  left: `clamp(64px, ${point.x}%, calc(100% - 64px))`,
                  top: `clamp(30px, ${point.y}%, calc(100% - 30px))`,
                }}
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
