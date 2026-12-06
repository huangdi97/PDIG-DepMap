import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useRuntime } from '../../app/store.tsx'
import { navigate } from '../../app/routes.ts'
import type { RecordsProjection, RecordView } from '../../runtime/protocol.ts'
import { Badge, EmptyState, Loading, SectionHeader } from '../../components/primitives/index.tsx'
import { Sensitive, SensitiveText } from '../../privacy/Sensitive.tsx'

/**
 * 记录 = PDIG 保存的**证据与判断**，不是交易流水：
 * - 这里没有金额、没有对方账号、没有逐笔交易列表；Observe ≠ Reality。
 * - 三个时间彼此独立：发生时间 / 记录时间 / 验证时间；任一缺失都如实写「未记录」。
 * - 分组按对象：同一对象上的变更、完成、验证、到期、来源新鲜度放在一起。
 * - 没有记录 ≠ 没有发生；空态必须说清楚这一点。
 * - 对象名一律经 `Sensitive` 渲染（标题/aria-label 不写敏感原文）。
 */
const KIND_LABEL: Record<string, string> = {
  action_completion: '动作完成',
  action_verification: '独立验证',
  change_plan: '变更计划',
  reality_drift: '现实漂移',
  node_expiry: '到期提醒',
  source_freshness: '来源新鲜度',
}

const FILTERS = [
  'all',
  'action_completion',
  'action_verification',
  'change_plan',
  'reality_drift',
] as const

interface RecordGroup {
  key: string
  nodeId: string | null
  nodeName: string | null
  records: RecordView[]
}

/** 按对象分组：归属由 Core 给出（nodeId/nodeName）；没有归属的放在最后一组，不猜。 */
function groupRecords(records: readonly RecordView[]): RecordGroup[] {
  const groups = new Map<string, RecordGroup>()
  for (const record of records) {
    const key = record.nodeId ?? '__unassigned__'
    const existing = groups.get(key)
    if (existing) {
      existing.records.push(record)
      continue
    }
    groups.set(key, {
      key,
      nodeId: record.nodeId,
      nodeName: record.nodeName,
      records: [record],
    })
  }
  return [...groups.values()].sort((a, b) => {
    if (a.nodeId === null) return 1
    if (b.nodeId === null) return -1
    return 0
  })
}

export function RecordsView(): ReactNode {
  const { runQuery, revision } = useRuntime()
  const [data, setData] = useState<RecordsProjection | null>(null)
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all')

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    void runQuery({ type: 'get_records' }).then((result) => {
      if (cancelled) return
      setData(result)
      setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [runQuery, revision])

  const records = useMemo(() => {
    if (!data) return []
    return filter === 'all' ? data.records : data.records.filter((record) => record.kind === filter)
  }, [data, filter])

  const groups = useMemo(() => groupRecords(records), [records])

  if (loading && !data) return <Loading label="正在读取记录" />
  if (!data) return <EmptyState title="无法读取记录" />

  const verifiedCount = data.records.filter((record) => record.verifiedAt !== null).length
  const noOccurredAt = data.records.filter((record) => record.occurredAt === null).length
  const objectCount = new Set(
    data.records.map((record) => record.nodeId).filter((id): id is string => id !== null),
  ).size

  return (
    <div className="stack" data-testid="records-view">
      <header className="page-head">
        <div>
          <p className="page-kicker">记录</p>
          <h1>证据与判断，不是流水</h1>
          <p className="page-lede">
            这里记录的是 PDIG
            保存的证据与判断（变更、完成、验证、到期、来源新鲜度），不是交易流水：没有金额、没有逐笔交易、没有对方账号。
            三个时间彼此独立；Core
            没有记录的发生时间会明确显示「发生时间未记录」，不会用完成时间或当前时间填充。
          </p>
        </div>
      </header>

      <section className="facts-row" aria-label="记录计数">
        <div className="fact">
          <span className="fact-value">{data.records.length}</span>
          <span className="fact-label">记录总数</span>
        </div>
        <div className="fact">
          <span className="fact-value">{objectCount}</span>
          <span className="fact-label">涉及对象</span>
        </div>
        <div className="fact">
          <span className="fact-value">{verifiedCount}</span>
          <span className="fact-label">已独立验证</span>
        </div>
        <div className="fact">
          <span className="fact-value">{noOccurredAt}</span>
          <span className="fact-label">发生时间未记录</span>
        </div>
      </section>

      <div className="chip-row" role="tablist" aria-label="记录筛选">
        {FILTERS.map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={filter === key}
            className={`chip ${filter === key ? 'active' : ''}`}
            onClick={() => setFilter(key)}
          >
            {key === 'all' ? '全部' : KIND_LABEL[key]}{' '}
            {key === 'all'
              ? data.records.length
              : data.records.filter((record) => record.kind === key).length}
          </button>
        ))}
      </div>

      {records.length === 0 ? (
        <div data-testid="records-empty">
          <EmptyState
            title="当前没有记录"
            detail="没有记录不代表没有发生，只表示这件事还没有写入 PDIG。记录不是流水，缺失也不会被补造。"
          />
        </div>
      ) : (
        <div className="record-groups" data-testid="records-groups">
          {groups.map((group) => (
            <section
              key={group.key}
              className="panel record-group"
              data-testid="record-group"
              data-node-id={group.nodeId ?? ''}
              aria-label={group.nodeId ? '对象的记录' : '未归属对象的记录'}
            >
              <SectionHeader
                title={group.nodeId ? '对象记录' : '未归属对象'}
                detail={`${group.records.length} 条记录 · 归属来自 Core 记录，不由界面推断`}
                action={
                  group.nodeId ? (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => navigate(`/infrastructure/${group.nodeId}`)}
                    >
                      查看对象
                    </button>
                  ) : undefined
                }
              />
              <p className="form-note">
                <Sensitive value={group.nodeName} />
              </p>
              <ol className="record-list">
                {group.records.map((record) => (
                  <li key={record.id} className="record-row record-row-detail">
                    <div className="record-head">
                      <Badge tone={record.kind === 'action_verification' ? 'ok' : 'neutral'}>
                        {KIND_LABEL[record.kind] ?? record.kind}
                      </Badge>
                      <span className="record-status">{record.status}</span>
                    </div>
                    <p className="record-title">
                      <SensitiveText value={record.title} />
                    </p>
                    <p className="record-sub">
                      <SensitiveText value={record.subtitle} />
                    </p>
                    <dl className="facts facts-grid clocks">
                      <div>
                        <dt>发生时间</dt>
                        <dd data-testid="occurred-at">{record.occurredAt ?? '发生时间未记录'}</dd>
                      </div>
                      <div>
                        <dt>记录时间</dt>
                        <dd>{record.recordedAt ?? '未记录'}</dd>
                      </div>
                      <div>
                        <dt>验证时间</dt>
                        <dd>{record.verifiedAt ?? '验证证据未记录'}</dd>
                      </div>
                      <div>
                        <dt>来源</dt>
                        <dd>{record.sourceType}</dd>
                      </div>
                      <div>
                        <dt>证据</dt>
                        <dd>
                          {record.evidenceRefs.length === 0
                            ? '验证证据未记录'
                            : record.evidenceRefs.join('、')}
                        </dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}

      <p className="form-note" data-testid="records-disclaimer">
        记录是证据，不是流水；没有记录不代表没有发生，也不代表系统中不存在这个对象。
      </p>
    </div>
  )
}
