import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useRuntime } from '../app/store.tsx'
import { navigate } from '../app/routes.ts'
import {
  Button,
  Dialog,
  EmptyState,
  Field,
  SectionHeader,
  Select,
} from '../components/primitives/index.tsx'
import { Sensitive } from '../privacy/Sensitive.tsx'
import {
  LAB_LEADS,
  addDays,
  agendaOf,
  buildAnonymousIcs,
  costsByMonth,
  dueWithin,
  groupByNode,
  localToday,
  monthAt,
  sumByCurrency,
  validDate,
  type LabAgendaItem,
  type LabCost,
} from './model.ts'
import { LAB_CATALOG } from './catalog.generated.ts'
import { useLab } from './store.tsx'

/** 每个实验室页面的边界横幅：说清这是示例数据、不写入 vault、不参与影响判定。 */
export function LabBanner(): ReactNode {
  return (
    <div className="lab-banner" role="note" data-testid="lab-banner">
      <strong>实验室 · 示例数据</strong>
      <p>
        订阅、日程与登记只保存在本机浏览器（未加密），不写入加密 vault，也不参与影响判定。
        订阅可关联你已确认的支付工具（仅用于展示与提醒，不构成新的现实关系）。
        请勿输入真实敏感信息；可在「我 → 实验室」随时清空。
      </p>
    </div>
  )
}

/** 实验室页内导航：三个试用面互相直达，不必绕回「我」。 */
export function LabTabs({ current }: { current: 'billing' | 'agenda' | 'trash' }): ReactNode {
  const items: Array<{ key: 'billing' | 'agenda' | 'trash'; label: string; route: string }> = [
    { key: 'billing', label: '订阅与费用', route: '/lab/billing' },
    { key: 'agenda', label: '日程与提醒', route: '/lab/agenda' },
    { key: 'trash', label: '回收站', route: '/lab/trash' },
  ]
  return (
    <nav className="lab-tabs" aria-label="实验室页面">
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          className={`lab-tab ${item.key === current ? 'active' : ''}`}
          aria-current={item.key === current ? 'page' : undefined}
          data-testid={`lab-tab-${item.key}`}
          onClick={() => {
            if (item.key !== current) navigate(item.route)
          }}
        >
          {item.label}
        </button>
      ))}
    </nav>
  )
}

/** 关闭态的统一门：深链/书签直达时不再渲染实验室内容（与「我」页承诺一致）。 */
function LabGate(): ReactNode {
  const { setEnabled } = useLab()
  return (
    <div className="stack" data-testid="lab-gate">
      <LabBanner />
      <section className="panel panel-quiet">
        <div className="section-header">
          <div>
            <h2>实验室未开启</h2>
            <p className="section-detail">
              你直达了实验室页面，但实验室当前是关闭的。开启后才会渲染内容；
              数据只存本机浏览器，不写入加密 vault，也不参与影响判定。
            </p>
          </div>
        </div>
        <Button variant="secondary" onClick={() => setEnabled(true)}>
          开启实验室
        </Button>
      </section>
    </div>
  )
}

/** 从 Runtime 读一次已确认支付工具（对象关联下拉与分组展示共用）。 */
function usePaymentNodes(): Array<{ id: string; name: string }> {
  const { runQuery, revision } = useRuntime()
  const [nodes, setNodes] = useState<Array<{ id: string; name: string }>>([])
  useEffect(() => {
    let cancelled = false
    void runQuery({ type: 'get_infrastructure' }).then((result) => {
      if (cancelled || !result) return
      setNodes(
        result.nodes
          .filter((node) => node.kind === 'payment_instrument' && !node.archived)
          .map((node) => ({ id: node.id, name: node.name })),
      )
    })
    return () => {
      cancelled = true
    }
  }, [runQuery, revision])
  return nodes
}

function MonthControl({
  month,
  offset,
  setOffset,
}: {
  month: string
  offset: number
  setOffset: (value: number) => void
}): ReactNode {
  const parts = month.split('-')
  const year = parts[0] ?? ''
  const rest = Number(parts[1] ?? '1')
  return (
    <div className="month">
      <button
        type="button"
        aria-label="上个月"
        disabled={offset <= -12}
        onClick={() => setOffset(offset - 1)}
      >
        ‹
      </button>
      <b>
        {year} 年 {rest} 月
      </b>
      <button
        type="button"
        aria-label="下个月"
        disabled={offset >= 11}
        onClick={() => setOffset(offset + 1)}
      >
        ›
      </button>
    </div>
  )
}

export function CostDialog({
  cost,
  presetNodeId,
  onClose,
}: {
  cost: LabCost | null
  presetNodeId?: string
  onClose: () => void
}): ReactNode {
  const { saveCost, trashCost } = useLab()
  const nodes = usePaymentNodes()
  const today = localToday()
  const [form, setForm] = useState<LabCost>(
    cost ?? {
      id: `lab-cost-${Math.random().toString(36).slice(2)}`,
      name: '',
      card: '',
      ...(presetNodeId !== undefined ? { nodeId: presetNodeId } : {}),
      price: '',
      currency: 'CNY',
      cycle: '每月',
      start: today,
    },
  )
  const [error, setError] = useState<string | null>(null)

  const namePresets = [...new Set(LAB_CATALOG.presets.应用)]
    .filter(
      (name) =>
        form.name.trim() !== '' && name.toLowerCase().includes(form.name.trim().toLowerCase()),
    )
    .slice(0, 8)

  const submit = (): void => {
    if (
      form.name.trim() === '' ||
      !/^\d{1,7}(\.\d{1,2})?$/.test(form.price) ||
      !validDate(form.start) ||
      (form.trial !== undefined &&
        form.trial !== '' &&
        (!validDate(form.trial) || form.trial > form.start)) ||
      (form.end !== undefined && form.end !== '' && (!validDate(form.end) || form.end < form.start))
    ) {
      setError('请核对名称、金额与扣费日期')
      return
    }
    saveCost({ ...form, name: form.name.trim() })
    onClose()
  }

  return (
    <Dialog
      title={cost !== null ? '编辑订阅' : '添加订阅'}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" onClick={submit}>
            保存订阅
          </Button>
        </>
      }
    >
      {cost !== null ? (
        <Button
          variant="danger"
          onClick={() => {
            trashCost(cost.id)
            onClose()
          }}
        >
          移至回收站
        </Button>
      ) : null}
      <Field
        label="订阅名称"
        value={form.name}
        placeholder="输入名称或选择预设"
        onChange={(event) => setForm({ ...form, name: event.target.value })}
      />
      {namePresets.length > 0 ? (
        <div className="choices">
          {namePresets.map((name) => (
            <button
              key={name}
              type="button"
              className="chip"
              onClick={() => setForm({ ...form, name })}
            >
              {name}
            </button>
          ))}
        </div>
      ) : null}
      <Select
        label="扣款对象（已确认支付工具）"
        value={form.nodeId ?? ''}
        onChange={(value) =>
          setForm((current) => {
            const next = { ...current }
            if (value === '') {
              delete next.nodeId
              next.card = ''
            } else {
              next.nodeId = value
              const node = nodes.find((item) => item.id === value)
              next.card = node?.name ?? ''
            }
            return next
          })
        }
        disabled={false}
        options={[
          { value: '', label: '未关联对象' },
          ...nodes.map((node) => ({ value: node.id, label: node.name, sensitive: true })),
          // 原关联对象已归档/删除时如实保留选项（否则 select 静默显示为空，误导用户）。
          ...(form.nodeId !== undefined && !nodes.some((node) => node.id === form.nodeId)
            ? [
                {
                  value: form.nodeId,
                  label: `${form.card !== '' ? form.card : '原关联对象'}（已归档或不可用）`,
                  sensitive: true,
                },
              ]
            : []),
        ]}
        hint="关联只用于展示与提醒；不产生新的现实关系，也不参与影响判定。"
      />
      {form.nodeId === undefined ? (
        <Field
          label="扣款对象标签（未关联时显示）"
          value={form.card}
          onChange={(event) => setForm({ ...form, card: event.target.value })}
        />
      ) : null}
      <Field
        label="每期金额"
        value={form.price}
        onChange={(event) => setForm({ ...form, price: event.target.value })}
      />
      <Select
        label="币种"
        value={form.currency}
        onChange={(value) => setForm({ ...form, currency: value })}
        options={LAB_CATALOG.options.currency.map((value) => ({ value, label: value }))}
      />
      <Select
        label="周期"
        value={form.cycle}
        onChange={(value) => setForm({ ...form, cycle: value as LabCost['cycle'] })}
        options={LAB_CATALOG.options.cycle.map((value) => ({ value, label: value }))}
      />
      <Field
        label="首次扣费日"
        value={form.start}
        placeholder="YYYY-MM-DD"
        onChange={(event) => setForm({ ...form, start: event.target.value })}
      />
      <Field
        label="试用结束（选填）"
        value={form.trial ?? ''}
        placeholder="YYYY-MM-DD"
        onChange={(event) =>
          setForm((current) => {
            const next = { ...current }
            if (event.target.value === '') {
              delete next.trial
            } else {
              next.trial = event.target.value
            }
            return next
          })
        }
      />
      <Field
        label="订阅截止（选填）"
        value={form.end ?? ''}
        placeholder="YYYY-MM-DD"
        onChange={(event) =>
          setForm((current) => {
            const next = { ...current }
            if (event.target.value === '') {
              delete next.end
            } else {
              next.end = event.target.value
            }
            return next
          })
        }
      />
      {error !== null ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      <p className="form-note">订阅只用于费用预测。付款关系需要在对象详情里单独确认。</p>
    </Dialog>
  )
}

export function LabBillingView(): ReactNode {
  const { state } = useLab()
  const nodes = usePaymentNodes()
  const [offset, setOffset] = useState(0)
  const [editing, setEditing] = useState<LabCost | null>(null)
  const [creating, setCreating] = useState(false)
  const today = localToday()
  const month = monthAt(offset, today)
  const inMonth = useMemo(() => costsByMonth(state.costs, month), [state.costs, month])
  const totals = sumByCurrency(inMonth)
  const groups = useMemo(
    () =>
      groupByNode(state.costs, nodes).filter((group) =>
        group.costs.some((cost) => costsByMonth([cost], month).length > 0),
      ),
    [state.costs, nodes, month],
  )

  if (!state.enabled) return <LabGate />

  return (
    <div className="stack" data-testid="lab-billing-view">
      <LabBanner />
      <LabTabs current="billing" />
      <MonthControl month={month} offset={offset} setOffset={setOffset} />
      <section className="callout">
        <span className="callout-kicker">当月预计订阅 · 按原币</span>
        <div className="currency-list">
          {totals.length === 0 ? (
            <p>本月暂无扣费</p>
          ) : (
            totals.map(([currency, total]) => (
              <span key={currency}>
                <small>{currency}</small>
                <b>{total}</b>
              </span>
            ))
          )}
        </div>
        <p>按首次扣费日和周期推算（示例数据），未读取任何真实流水。</p>
      </section>

      <section className="panel">
        <SectionHeader
          title="按扣款对象汇总"
          detail="关联对象后按已确认对象名汇总；点击可查看对象详情。"
        />
        {groups.length === 0 ? (
          <EmptyState
            title="本月没有预计扣费"
            detail="在「所有订阅」里添加，并可关联已确认的支付工具。"
          />
        ) : (
          <ul className="material-list">
            {groups.map((group) => (
              <li key={group.key}>
                <div className="material-row">
                  <span className="object-name">
                    {group.nodeId !== null ? (
                      <Sensitive value={group.label} />
                    ) : (
                      <span>{group.label}</span>
                    )}
                  </span>
                  <span className="object-meta">
                    {sumByCurrency(group.costs.flatMap((cost) => costsByMonth([cost], month)))
                      .map(([currency, total]) => `${currency} ${total}`)
                      .join(' · ')}
                    {group.nodeId !== null ? (
                      <button
                        type="button"
                        className="text-btn"
                        onClick={() => navigate(`/infrastructure/${group.nodeId}`)}
                      >
                        查看对象 →
                      </button>
                    ) : null}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <SectionHeader title="扣费时间线" />
        {inMonth.length === 0 ? (
          <EmptyState title="本月无预计扣费" />
        ) : (
          <ul className="material-list">
            {inMonth.map((entry) => (
              <li key={`${entry.id}-${entry.date}`}>
                <button
                  type="button"
                  className="material-row"
                  onClick={() =>
                    setEditing(state.costs.find((cost) => cost.id === entry.id) ?? null)
                  }
                >
                  <span className="object-name">{entry.name}</span>
                  <span className="object-meta">
                    {Number(entry.date.slice(5, 7))}月{Number(entry.date.slice(8))}日 ·{' '}
                    {entry.nodeId !== undefined ? <Sensitive value={entry.card} /> : entry.card} ·{' '}
                    {entry.currency} {entry.price}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <SectionHeader
          title="所有订阅"
          action={
            <button type="button" className="text-btn" onClick={() => setCreating(true)}>
              ＋ 添加订阅
            </button>
          }
        />
        <ul className="material-list">
          {state.costs
            .filter((cost) => !cost.trash)
            .map((cost) => (
              <li key={cost.id}>
                <button type="button" className="material-row" onClick={() => setEditing(cost)}>
                  <span className="object-name">{cost.name}</span>
                  <span className="object-meta">
                    {cost.nodeId !== undefined ? <Sensitive value={cost.card} /> : cost.card} ·{' '}
                    {cost.cycle} · {cost.currency} {cost.price}
                  </span>
                </button>
              </li>
            ))}
        </ul>
      </section>

      {creating ? <CostDialog cost={null} onClose={() => setCreating(false)} /> : null}
      {editing !== null ? <CostDialog cost={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  )
}

function AgendaDialog({ onClose }: { onClose: () => void }): ReactNode {
  const { addDate } = useLab()
  const today = localToday()
  const [owner, setOwner] = useState('移动示例号')
  const [title, setTitle] = useState('号码保号')
  const [date, setDate] = useState(addDays(today, 7))
  const [error, setError] = useState<string | null>(null)

  return (
    <Dialog
      title="添加日程"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              if (!validDate(date) || date < today || owner.trim() === '' || title.trim() === '') {
                setError('请核对日期、提醒内容和对象')
                return
              }
              addDate({ owner: owner.trim(), title: title.trim(), date })
              onClose()
            }}
          >
            保存日程
          </Button>
        </>
      }
    >
      <Field
        label="对象（示例标签）"
        value={owner}
        onChange={(event) => setOwner(event.target.value)}
      />
      <Select
        label="提醒内容"
        value={title}
        onChange={setTitle}
        options={[
          '号码保号',
          '信用卡还款',
          '年费核对',
          '账单核对',
          '订阅续费',
          'eSIM 激活截止',
        ].map((value) => ({ value, label: value }))}
      />
      <Field
        label="到期日"
        value={date}
        placeholder="YYYY-MM-DD"
        onChange={(event) => setDate(event.target.value)}
      />
      {error !== null ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </Dialog>
  )
}

/** 事件详情：当天全部事件逐条展示，可核对；号码保号可登记；关联对象可查看。 */
function EventDialog({
  events,
  onClose,
}: {
  events: LabAgendaItem[]
  onClose: () => void
}): ReactNode {
  const { markDone, registerKeep } = useLab()
  const today = localToday()
  const [keepingId, setKeepingId] = useState<string | null>(null)
  const [nextDate, setNextDate] = useState(addDays(today, 30))
  const [error, setError] = useState<string | null>(null)
  return (
    <Dialog
      title={events.length > 1 ? `日程详情 · ${events.length} 项` : '日程详情'}
      onClose={onClose}
      footer={
        <Button variant="ghost" onClick={onClose}>
          关闭
        </Button>
      }
    >
      {events.map((event) => (
        <div key={event.id} className="reason-panel" style={{ marginBottom: 10 }}>
          <span className="callout-kicker">{event.date}</span>
          <h2 style={{ margin: '6px 0 4px', fontSize: 17 }}>{event.title}</h2>
          <p>
            {event.nodeId !== undefined ? <Sensitive value={event.owner} /> : event.owner}
            {event.kindHint !== undefined ? ` · ${event.kindHint}` : ''}
          </p>
          <div className="inline-actions">
            {event.nodeId !== undefined ? (
              <Button
                variant="secondary"
                onClick={() => navigate(`/infrastructure/${event.nodeId}`)}
              >
                查看对象 →
              </Button>
            ) : null}
            {event.title === '号码保号' ? (
              <Button
                variant="primary"
                onClick={() => setKeepingId(keepingId === event.id ? null : event.id)}
              >
                登记保号
              </Button>
            ) : null}
            <Button
              variant="secondary"
              onClick={() => {
                markDone(event.id)
                onClose()
              }}
            >
              标记已核对
            </Button>
          </div>
          {keepingId === event.id ? (
            <>
              <Field
                label="下次保号日"
                value={nextDate}
                placeholder="YYYY-MM-DD"
                onChange={(e) => setNextDate(e.target.value)}
              />
              {error !== null ? (
                <p className="form-error" role="alert">
                  {error}
                </p>
              ) : null}
              <Button
                variant="primary"
                onClick={() => {
                  if (!validDate(nextDate) || nextDate <= today) {
                    setError('请选择未来的日期')
                    return
                  }
                  registerKeep(event.owner, nextDate, event.nodeId)
                  onClose()
                }}
              >
                确认登记
              </Button>
            </>
          ) : null}
        </div>
      ))}
    </Dialog>
  )
}
function EventLine({
  event,
  today,
  onOpen,
}: {
  event: LabAgendaItem
  today: string
  onOpen: () => void
}): ReactNode {
  const delta = Math.round((Date.parse(event.date) - Date.parse(today)) / 86_400_000)
  const when =
    delta === 0
      ? '今天'
      : delta === 1
        ? '明天'
        : `${Number(event.date.slice(5, 7))}月${Number(event.date.slice(8))}日`
  return (
    <button type="button" className="material-row event-line" onClick={onOpen}>
      <span className="object-name">{event.title}</span>
      <span className="object-meta">
        {event.nodeId !== undefined ? <Sensitive value={event.owner} /> : event.owner}
        <span className={`when ${delta <= 1 ? 'urgent' : ''}`}>{when}</span>
      </span>
    </button>
  )
}

export function LabAgendaView(): ReactNode {
  const { state, setLead, setNotify, markNotified } = useLab()
  const [offset, setOffset] = useState(0)
  const [adding, setAdding] = useState(false)
  const [openEvents, setOpenEvents] = useState<LabAgendaItem[] | null>(null)
  const today = localToday()
  const month = monthAt(offset, today)
  const agenda = useMemo(() => agendaOf(state, today), [state, today])
  const inMonth = agenda.filter((event) => event.date.startsWith(month))
  const monthParts = month.split('-')
  const year = Number(monthParts[0])
  const rest = Number(monthParts[1])
  const firstWeekday = (new Date(Date.UTC(year, rest - 1, 1)).getUTCDay() + 6) % 7
  const daysInMonth = new Date(Date.UTC(year, rest, 0)).getUTCDate()
  const todayDay = month === today.slice(0, 7) ? Number(today.slice(8)) : 0
  const due = useMemo(
    () => dueWithin(agenda, state.settings.lead, today),
    [agenda, state.settings.lead, today],
  )
  const nearest = due[0]

  // 提醒接线：仅页面打开期间检查（挂载时 + 每 30 分钟），每天至多一条匿名合并通知。
  useEffect(() => {
    if (!state.settings.notify || typeof window.Notification === 'undefined') return
    if (window.Notification.permission !== 'granted') return
    const check = (): void => {
      const dueNow = dueWithin(agendaOf(state, localToday()), state.settings.lead, localToday())
      if (dueNow.length === 0) return
      if (state.settings.lastNotifiedOn === localToday()) return
      try {
        new window.Notification('个人维护提醒', {
          body: `你有 ${dueNow.length} 项日程即将到期，请解锁查看。`,
        })
        markNotified(localToday())
      } catch {
        // 通知失败不打扰用户（浏览器策略可能拦截非前台通知）。
      }
    }
    check()
    const timer = window.setInterval(check, 30 * 60_000)
    return () => window.clearInterval(timer)
  }, [state, markNotified])

  const exportIcs = (): void => {
    const { ics } = buildAnonymousIcs(agenda, new Date())
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'PDIG-lab.ics'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 3000)
  }

  if (!state.enabled) return <LabGate />

  return (
    <div className="stack" data-testid="lab-agenda-view">
      <LabBanner />
      <LabTabs current="agenda" />
      <MonthControl month={month} offset={offset} setOffset={setOffset} />

      <section className="panel panel-flush">
        <div className="calendar" role="grid" aria-label={`${year} 年 ${rest} 月日历`}>
          {'一二三四五六日'.split('').map((day) => (
            <b key={day}>{day}</b>
          ))}
          {Array.from({ length: firstWeekday }, (_, index) => (
            <span key={`blank-${index}`} />
          ))}
          {Array.from({ length: daysInMonth }, (_, index) => {
            const day = index + 1
            const date = `${month}-${`${day}`.padStart(2, '0')}`
            const dayEvents = inMonth.filter((event) => event.date === date)
            const interactive = dayEvents.length > 0
            return interactive ? (
              <button
                key={date}
                type="button"
                className={`calendar-day due ${day === todayDay ? 'now' : ''}`}
                onClick={() => setOpenEvents(dayEvents)}
                aria-label={`${rest} 月 ${day} 日 · ${dayEvents.length} 项日程`}
              >
                {day}
              </button>
            ) : (
              <span key={date} className={`calendar-day ${day === todayDay ? 'now' : ''}`}>
                {day}
              </span>
            )
          })}
        </div>
      </section>

      <section className="panel">
        <SectionHeader
          title={`本月日程 · ${inMonth.length}`}
          detail="点日期或条目查看详情、核对或登记。"
          action={
            <button type="button" className="text-btn" onClick={() => setAdding(true)}>
              ＋ 添加日程
            </button>
          }
        />
        {inMonth.length === 0 ? (
          <EmptyState title="本月暂无待办" />
        ) : (
          <ul className="material-list">
            {inMonth.map((event) => (
              <li key={event.id}>
                <EventLine event={event} today={today} onOpen={() => setOpenEvents([event])} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel" data-testid="lab-reminder-settings">
        <SectionHeader
          title="提醒设置"
          detail="仅页面打开期间检查；无系统后台推送，不含对象名与金额。"
        />
        <div className="choices" role="radiogroup" aria-label="提醒提前量">
          {LAB_LEADS.map((lead) => (
            <button
              key={lead}
              type="button"
              role="radio"
              aria-checked={state.settings.lead === lead}
              className={`chip ${state.settings.lead === lead ? 'active' : ''}`}
              onClick={() => setLead(lead)}
            >
              {lead}
            </button>
          ))}
        </div>
        <p className="form-note" data-testid="lab-reminder-preview">
          {nearest === undefined
            ? '按当前提前量：窗口内暂无到期项。'
            : `按当前提前量：窗口内 ${due.length} 项，最近 ${
                nearest.date === today ? '今天' : nearest.date
              }（${nearest.title}）。`}
        </p>
        <label className="check">
          <input
            type="checkbox"
            checked={state.settings.notify}
            data-testid="lab-notify"
            onChange={(event) => {
              const wanted = event.target.checked
              setNotify(wanted)
              if (
                wanted &&
                typeof window.Notification !== 'undefined' &&
                window.Notification.permission === 'default'
              ) {
                void window.Notification.requestPermission()
              }
            }}
          />
          开启本页提醒（每天至多一条匿名合并通知）
        </label>
        <p className="form-note" data-testid="lab-notify-status">
          {typeof window.Notification === 'undefined'
            ? '浏览器通知权限：此浏览器不支持通知；偏好已保存，但不会弹出通知。'
            : window.Notification.permission === 'granted'
              ? '浏览器通知权限：已授权。'
              : window.Notification.permission === 'denied'
                ? '浏览器通知权限：已被拒绝；请在浏览器设置中允许后重开本页。'
                : '浏览器通知权限：尚未申请；重新勾选时会向浏览器申请。'}
        </p>
      </section>

      <section className="panel" data-testid="lab-maintenance-records">
        <SectionHeader
          title="维护登记"
          detail="充值与保号在对象详情页的实验室区登记；这里只读展示。"
        />
        {state.records.length === 0 ? (
          <EmptyState title="还没有登记" detail="在手机号对象的实验室区登记充值或完成保号。" />
        ) : (
          <ul className="material-list">
            {state.records.map((record) => (
              <li key={record.id}>
                <div className="material-row">
                  <span className="object-name">
                    {record.kind === 'charge' ? '充值登记' : '完成保号'} · {record.label}
                  </span>
                  <span className="object-meta">
                    {record.detail} · {record.at}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="inline-actions">
        <Button variant="secondary" onClick={() => navigate('/records')}>
          查看正式记录
        </Button>
        <Button variant="primary" onClick={exportIcs}>
          导出匿名日历
        </Button>
      </div>
      <p className="form-note">导出的 .ics 按天合并为匿名全天事件，不含对象名称与金额。</p>

      {adding ? <AgendaDialog onClose={() => setAdding(false)} /> : null}
      {openEvents !== null ? (
        <EventDialog events={openEvents} onClose={() => setOpenEvents(null)} />
      ) : null}
    </div>
  )
}

export function LabTrashView(): ReactNode {
  const { state, restoreCost, clearAll } = useLab()
  const trashed = state.costs.filter((cost) => cost.trash === true)
  if (!state.enabled) return <LabGate />

  return (
    <div className="stack" data-testid="lab-trash-view">
      <LabBanner />
      <LabTabs current="trash" />
      <p className="page-lede">
        对象的归档/恢复走正式能力（对象详情 → 归档对象）；这里只管实验室订阅。
      </p>
      <section className="panel">
        <SectionHeader title="回收站" />
        {trashed.length === 0 ? (
          <EmptyState
            title="回收站为空"
            detail="在订阅编辑里选择「移至回收站」后，可在这里恢复。"
          />
        ) : (
          <ul className="material-list">
            {trashed.map((cost) => (
              <li key={cost.id}>
                <div className="material-row">
                  <span className="object-name">{cost.name}</span>
                  <button type="button" className="text-btn" onClick={() => restoreCost(cost.id)}>
                    恢复
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel panel-danger">
        <SectionHeader
          title="清空实验室数据"
          detail="删除本机浏览器里的全部实验室示例数据，下次启用时重建。"
        />
        <Button variant="danger" onClick={clearAll}>
          清空实验室数据
        </Button>
      </section>
    </div>
  )
}
