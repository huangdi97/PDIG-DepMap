import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useRuntime } from '../../app/store.tsx'
import { navigate } from '../../app/routes.ts'
import { useRegionParam } from '../../app/region.ts'
import { kindLabel } from '../../app/labels.ts'
import type { NowProjection } from '../../runtime/protocol.ts'
import { WorldHero } from '../../earth/WorldHero.tsx'
import {
  Badge,
  Button,
  EmptyState,
  Fact,
  Loading,
  SectionHeader,
} from '../../components/primitives/index.tsx'
import { Sensitive, SensitiveText } from '../../privacy/Sensitive.tsx'
import { agendaOf, localToday } from '../../lab/model.ts'
import { useLab } from '../../lab/store.tsx'
import { RegionBanner, RegionDrawer } from '../region/RegionLens.tsx'

/**
 * 统计卡的数字只来自 Core 的 `byKind` 聚合（不新增分类、不推算）。
 * 卡片是「已确认对象的种类计数」，不是安全分。
 */
const STAT_CARDS: Array<{
  kind: string
  label: string
  tone: string
  glyph: string
  hint: string
}> = [
  {
    kind: 'payment_instrument',
    label: '银行卡',
    tone: 'amber',
    glyph: '▣',
    hint: '支付工具（已确认对象数）',
  },
  {
    kind: 'identity_anchor',
    label: '手机号',
    tone: 'green',
    glyph: '▤',
    hint: '身份锚点（手机号 / 邮箱已确认对象数）',
  },
  { kind: 'account', label: '账户', tone: 'blue', glyph: '◎', hint: '账户（已确认对象数）' },
  { kind: 'service', label: '服务', tone: 'purple', glyph: '✧', hint: '服务（已确认对象数）' },
]

export function NowView(): ReactNode {
  const { runQuery, revision } = useRuntime()
  const [data, setData] = useState<NowProjection | null>(null)
  const [loading, setLoading] = useState(true)
  const [region, setRegion] = useRegionParam()
  const [drawerOpen, setDrawerOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    void runQuery({ type: 'get_now' }).then((result) => {
      if (cancelled) return
      setData(result)
      setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [runQuery, revision])

  if (loading && !data) return <Loading label="正在读取已确认现实" />
  if (!data)
    return <EmptyState title="暂时无法读取数据" detail="请重新加载页面或检查浏览器存储状态。" />

  /**
   * 地区视角只收敛「展示哪些已确认实体」：
   * - 对象清单直接用 Core 的地区 bucket（与摘要里的计数同源）；
   * - 发现/变更按对象归属过滤，未知归属不会因为“可能有关”被拉进来。
   */
  const selectedRegion =
    region === null
      ? null
      : (data.regionLens.regions.find((candidate) => candidate.territoryCode === region) ?? null)
  const regionLabel = selectedRegion?.label ?? region ?? ''
  const regionObjects = selectedRegion?.objects ?? []
  const regionNodeIds = new Set(regionObjects.map((node) => node.id))
  const scopedInfrastructure =
    region === null
      ? data.keyInfrastructure
      : [...regionObjects].sort(
          (a, b) => b.dependencyCount - a.dependencyCount || a.name.localeCompare(b.name),
        )
  const scopedFindings =
    region === null
      ? data.attention
      : data.attention.filter((finding) =>
          finding.relatedNodeIds.some((id) => regionNodeIds.has(id)),
        )
  const scopedChanges =
    region === null
      ? data.changes
      : data.changes.filter(
          (plan) => plan.targetNodeId !== null && regionNodeIds.has(plan.targetNodeId),
        )

  const kindCount = (kind: string): number =>
    data.byKind.find((entry) => entry.kind === kind)?.count ?? 0

  const selectRegion = (code: string | null): void => {
    setRegion(code)
    setDrawerOpen(code !== null)
  }
  const exitRegion = (): void => {
    setRegion(null)
    setDrawerOpen(false)
  }

  return (
    <div className="stack" data-testid="now-view" data-region={region ?? ''}>
      {data.regionLens.status === 'needs_review' ? (
        <div className="alert alert-warn" role="alert" data-testid="region-conflict">
          <strong>地区事实冲突待复核</strong>
          <p>
            同一侧面确认了不同地区（{data.regionLens.conflictTerritories.join(' / ')}）。
            冲突解决前，这些对象不会出现在地区胶囊与地区视图中；请到对象详情复核地区事实。
          </p>
        </div>
      ) : null}

      {region !== null ? (
        <RegionBanner
          code={region}
          label={regionLabel}
          objects={regionObjects}
          onExit={exitRegion}
        />
      ) : null}

      <section className="panel panel-earth" aria-label="全球基础设施">
        <WorldHero
          regions={data.regionLens.regions}
          links={data.regionLinks ?? []}
          selectedRegion={region}
          onSelectRegion={selectRegion}
        />
        {data.regionLens.unassignedCount > 0 ? (
          <p className="region-summary-note">
            另有 {data.regionLens.unassignedCount} 个对象未记录地区。
          </p>
        ) : null}
      </section>

      <section className="stat-row" aria-label="已确认对象统计">
        {STAT_CARDS.map((card) => (
          <div key={card.kind} className={`stat-card fact tone-${card.tone}`} title={card.hint}>
            <span className="stat-glyph" aria-hidden="true">
              {card.glyph}
            </span>
            <span className="fact-value">{kindCount(card.kind)}</span>
            <span className="fact-label">{card.label}</span>
          </div>
        ))}
      </section>

      <section className="facts-row facts-row-compact" aria-label="已确认事实计数">
        <Fact label="已确认对象" value={data.counts.nodes} />
        <Fact label="已确认关系" value={data.counts.dependencies} />
        <Fact label="关键性未知的关系" value={data.counts.unknownCriticality} />
        <Fact label="待验证变更" value={data.counts.pendingVerifications} />
      </section>

      <section
        className="panel"
        data-testid="now-infrastructure"
        data-region={region ?? ''}
        aria-label={region === null ? '关键基础设施' : `${regionLabel}的关键基础设施`}
      >
        <SectionHeader
          title={region === null ? '关键基础设施' : `关键基础设施 · ${regionLabel}`}
          detail={
            scopedInfrastructure.length === 0
              ? region === null
                ? '还没有任何已记录对象。'
                : '该地区以外的对象不会在这里出现。'
              : '按依赖数量排序，不代表安全程度。'
          }
          action={<Button onClick={() => navigate('/infrastructure')}>查看全部</Button>}
        />
        {scopedInfrastructure.length === 0 ? (
          region === null ? (
            <EmptyState
              title="当前没有已记录的基础设施"
              detail="这里没有记录，不代表现实中没有这些对象。"
              action={
                <Button variant="primary" onClick={() => navigate('/infrastructure')}>
                  添加第一个对象
                </Button>
              }
            />
          ) : (
            <EmptyState
              title="没有该地区的已确认对象"
              detail="这里没有记录，不代表现实中不存在；系统不会回退到未确认数据，也不会把其它地区的对象算进来。"
              action={
                <Button variant="ghost" onClick={exitRegion}>
                  回到全球视角
                </Button>
              }
            />
          )
        ) : (
          <ul className="object-list">
            {scopedInfrastructure.map((node) => (
              <li key={node.id}>
                <button
                  type="button"
                  className="object-row"
                  onClick={() => navigate(`/infrastructure/${node.id}`)}
                >
                  <span className="object-name">
                    <Sensitive value={node.name} />
                  </span>
                  <span className="object-meta">
                    {kindLabel(node.kind)}
                    {node.issuer ? ' · ' : ''}
                    {node.issuer ? <Sensitive value={node.issuer} /> : null}
                  </span>
                  <span className="object-count">{node.dependencyCount} 条关系</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel" data-testid="now-attention" aria-label="需要处理">
        <SectionHeader
          title={`需要处理${scopedFindings.length > 0 ? `（${scopedFindings.length}）` : ''}`}
          detail="来自已确认关系"
          action={<Button onClick={() => navigate('/findings')}>查看全部 →</Button>}
        />
        {scopedFindings.length === 0 ? (
          <p className="attention-empty">暂无已记录事项；未知不等于安全。</p>
        ) : (
          <ul className="attention-list">
            {scopedFindings.map((finding) => (
              <li key={finding.id}>
                <button
                  type="button"
                  className="attention-row"
                  onClick={() => navigate('/findings')}
                >
                  <span className="attention-mark" aria-hidden="true">
                    !
                  </span>
                  <span className="attention-text">
                    <SensitiveText value={finding.what} />
                    <span className="attention-meta">
                      {finding.type} · {finding.affectedCapability}
                    </span>
                  </span>
                  <span className="attention-chevron" aria-hidden="true">
                    ›
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <SectionHeader
          title="正在变化"
          detail="变更计划是意图与影响快照，不是已经发生的现实。"
          action={<Button onClick={() => navigate('/change')}>变更中心</Button>}
        />
        {scopedChanges.length === 0 ? (
          <EmptyState
            title="当前没有进行中的变更"
            detail="没有计划不代表没有风险；只是目前没有已记录的变更意图。"
          />
        ) : (
          <ul className="plan-list">
            {scopedChanges.map((plan) => (
              <li key={plan.id}>
                <button
                  type="button"
                  className="plan-row"
                  onClick={() => navigate(`/change/${plan.id}`)}
                >
                  <span className="plan-title">
                    {plan.title}
                    {plan.targetName ? (
                      <>
                        {' · '}
                        <Sensitive value={plan.targetName} />
                      </>
                    ) : null}
                  </span>
                  <span className="plan-meta">
                    {plan.stale ? (
                      <Badge tone="warn">需要重新分析</Badge>
                    ) : (
                      <Badge>{plan.workflowState}</Badge>
                    )}{' '}
                    <Badge tone={plan.pendingVerificationCount > 0 ? 'warn' : 'neutral'}>
                      待验证 {plan.pendingVerificationCount}
                    </Badge>
                  </span>
                  <span className="track" aria-hidden="true">
                    <i
                      style={{
                        width: `${plan.actionCount > 0 ? Math.round((100 * plan.doneCount) / plan.actionCount) : 0}%`,
                      }}
                    />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <LabAgendaPeek />

      <section className="panel panel-next">
        <SectionHeader title="下一步" />
        {data.nextSteps.length === 0 ? (
          <EmptyState
            title="暂时没有必须处理的下一步"
            detail="你可以继续补充已确认的关系，或检查尚未验证的变更。"
          />
        ) : (
          <ol className="next-list">
            {data.nextSteps.map((step) => (
              <li key={step.id}>
                <button type="button" className="next-row" onClick={() => navigate(step.route)}>
                  <span className="next-label">
                    <SensitiveText value={step.label} />
                  </span>
                  <span className="next-detail">
                    <SensitiveText value={step.detail} />
                  </span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>

      {region !== null && drawerOpen ? (
        <RegionDrawer
          code={region}
          label={regionLabel}
          objects={regionObjects}
          unassignedCount={data.regionLens.unassignedCount}
          onExit={exitRegion}
          onClose={() => setDrawerOpen(false)}
        />
      ) : null}
    </div>
  )
}

/** 实验室开启时，首页展示近期日程（带实验室标记；关闭时不渲染任何实验室内容）。 */
function LabAgendaPeek(): ReactNode {
  const { state } = useLab()
  const today = localToday()
  const items = useMemo(
    () => (state.enabled ? agendaOf(state, today).slice(0, 3) : []),
    [state, today],
  )
  if (!state.enabled) return null
  return (
    <section className="panel" data-testid="lab-agenda-peek">
      <SectionHeader
        title="近期日程（实验室）"
        detail="实验室示例日程与订阅推算；不参与影响判定。"
        action={<Button onClick={() => navigate('/lab/agenda')}>全部日程</Button>}
      />
      {items.length === 0 ? (
        <p className="form-note">当前没有待办。</p>
      ) : (
        <ul className="material-list">
          {items.map((event) => (
            <li key={event.id}>
              <button
                type="button"
                className="material-row"
                onClick={() => navigate('/lab/agenda')}
              >
                <span className="object-name">{event.title}</span>
                <span className="object-meta">
                  {event.owner} · {event.date}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
