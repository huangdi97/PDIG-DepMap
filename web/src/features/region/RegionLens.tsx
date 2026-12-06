/**
 * Region Lens 的消费端表面：地区视角条 + 地区抽屉。
 *
 * 纪律（spec/proposals/region-facts-v1.md）：
 * - 抽屉里的对象清单来自 Core 的地区 bucket（`RegionAggregate.objects`），
 *   与 `objectCount` 是同一批对象 —— 不允许 UI 自己再筛一遍造成数字与清单不一致。
 * - 只列**已确认**对象。未记录地区的对象只会以数量出现（未记录 ≠ 现实中不存在），
 *   绝不被推断进某个地区。
 * - 地区只是观察视角：这里没有新建 RegionFact 的入口。
 */
import type { ReactNode } from 'react'
import type { NodeSummary } from '../../runtime/protocol.ts'
import { Dialog, EmptyState } from '../../components/primitives/index.tsx'
import { navigate } from '../../app/routes.ts'
import { groupByKind } from '../../app/labels.ts'
import { Sensitive } from '../../privacy/Sensitive.tsx'

export interface RegionScopeProps {
  code: string
  /** 地区展示名（来自 Core 的 RegionAggregate.label）；该地区没有聚合时用 code。 */
  label: string
  /** 该地区的已确认对象；无聚合时为空数组。 */
  objects: NodeSummary[]
  /** 没有当前地区事实的已确认对象数量（来自 RegionLens.unassignedCount）。 */
  unassignedCount: number
  onExit: () => void
}

/** 顶部「地区视角」标识 + 明确出口。 */
export function RegionBanner({
  code,
  label,
  objects,
  onExit,
}: Omit<RegionScopeProps, 'unassignedCount'>): ReactNode {
  return (
    <div className="region-banner" data-testid="region-banner" role="status" aria-live="polite">
      <div className="region-banner-text">
        <p className="region-banner-kicker">地区视角</p>
        <p className="region-banner-title">
          <strong data-testid="region-banner-label">{label}</strong>
          <span className="region-banner-code" data-testid="region-banner-code">
            {code}
          </span>
        </p>
        <p className="region-banner-detail">
          已确认对象 <span data-testid="region-banner-count">{objects.length}</span> 个。
          这里只展示该地区已确认的对象与派生结果，没有地区事实的对象不会被算到任何地区。
        </p>
      </div>
      <button type="button" className="btn btn-secondary" onClick={onExit}>
        回到全球
      </button>
    </div>
  )
}

/** 地区抽屉：按 kind 分组的已确认对象清单。 */
export function RegionDrawer({
  code,
  label,
  objects,
  unassignedCount,
  onExit,
  onClose,
}: RegionScopeProps & { onClose: () => void }): ReactNode {
  const groups = groupByKind(objects)
  return (
    <Dialog
      title={`地区：${label}`}
      onClose={onClose}
      wide
      footer={
        <>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              onClose()
              navigate('/infrastructure')
            }}
          >
            在基础设施中查看
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              onExit()
              onClose()
            }}
          >
            回到全球
          </button>
        </>
      }
    >
      <div className="region-summary" data-testid="region-drawer" data-region={code}>
        <p className="region-drawer-code">
          {label} · {code}
        </p>
        {objects.length === 0 ? (
          <EmptyState
            title="没有该地区的已确认对象"
            detail="这里没有记录，不代表现实中不存在这些对象；也不会用未确认数据补位。"
          />
        ) : (
          <>
            <p className="region-drawer-count">
              已确认对象 <strong data-testid="region-drawer-count">{objects.length}</strong> 个
            </p>
            <div className="region-groups">
              {groups.map((group) => (
                <section key={group.kind} className="region-group" aria-label={group.label}>
                  <h3>
                    {group.label}
                    <span className="region-group-count">{group.items.length}</span>
                  </h3>
                  <ul>
                    {group.items.map((node) => (
                      <li key={node.id}>
                        <button
                          type="button"
                          className="region-object"
                          data-testid="region-object"
                          onClick={() => {
                            onClose()
                            navigate(`/infrastructure/${node.id}`)
                          }}
                        >
                          <span className="region-object-name">
                            <Sensitive value={node.name} />
                          </span>
                          <span className="region-object-meta">{node.dependencyCount} 条关系</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}
        {unassignedCount > 0 ? (
          <p className="region-summary-note" data-testid="region-unassigned">
            另有 {unassignedCount}{' '}
            个已确认对象未记录地区事实（未记录不代表不存在，也不会被推断进该地区）。
          </p>
        ) : null}
      </div>
    </Dialog>
  )
}
