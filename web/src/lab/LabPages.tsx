import { useMemo, useState, type ReactNode } from 'react'
import { navigate } from '../app/routes.ts'
import {
  Button,
  Dialog,
  EmptyState,
  Field,
  SectionHeader,
  Select,
} from '../components/primitives/index.tsx'
import {
  addDays,
  agendaOf,
  buildAnonymousIcs,
  costsByMonth,
  localToday,
  monthAt,
  sumByCurrency,
  validDate,
  type LabAgendaItem,
  type LabCost,
} from './model.ts'
import { useLab } from './store.tsx'

/** 每个实验室页面的边界横幅：说清这是示例数据、不写入 vault、不参与影响判定。 */
export function LabBanner(): ReactNode {
  return (
    <div className="lab-banner" role="note" data-testid="lab-banner">
      <strong>实验室 · 示例数据</strong>
      <p>
        订阅、日程与登记只保存在本机浏览器（未加密），不写入加密 vault，也不参与影响判定。
        请勿输入真实敏感信息；可在「我 → 实验室」随时清空。
      </p>
    </div>
  )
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
        {year} 年 {Number(rest)} 月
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

function CostDialog({ cost, onClose }: { cost: LabCost | null; onClose: () => void }): ReactNode {
  const { state, saveCost, trashCost } = useLab()
  const today = localToday()
  const [form, setForm] = useState<LabCost>(
    cost ?? {
      id: `lab-cost-${Math.random().toString(36).slice(2)}`,
      name: '',
      card: state.costs[0]?.card ?? '示例卡',
      price: '',
      currency: 'CNY',
      cycle: '每月',
      start: today,
    },
  )
  const [error, setError] = useState<string | null>(null)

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
        onChange={(event) => setForm({ ...form, name: event.target.value })}
      />
      <Field
        label="扣款对象（示例标签）"
        value={form.card}
        onChange={(event) => setForm({ ...form, card: event.target.value })}
        hint="实验室数据不关联真实对象；与 vault 的关联将随实验室后续接入。"
      />
      <Field
        label="每期金额"
        value={form.price}
        onChange={(event) => setForm({ ...form, price: event.target.value })}
      />
      <Select
        label="币种"
        value={form.currency}
        onChange={(value) => setForm({ ...form, currency: value })}
        options={[
          { value: 'CNY', label: 'CNY 人民币' },
          { value: 'HKD', label: 'HKD 港币' },
          { value: 'JPY', label: 'JPY 日元' },
          { value: 'USD', label: 'USD 美元' },
        ]}
      />
      <Select
        label="周期"
        value={form.cycle}
        onChange={(value) => setForm({ ...form, cycle: value as LabCost['cycle'] })}
        options={[
          { value: '每周', label: '每周' },
          { value: '每月', label: '每月' },
          { value: '每季', label: '每季' },
          { value: '每半年', label: '每半年' },
          { value: '每年', label: '每年' },
        ]}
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
  const [offset, setOffset] = useState(0)
  const [editing, setEditing] = useState<LabCost | null>(null)
  const [creating, setCreating] = useState(false)
  const today = localToday()
  const month = monthAt(offset, today)
  const inMonth = useMemo(() => costsByMonth(state.costs, month), [state.costs, month])
  const totals = sumByCurrency(inMonth)
  const cards = [...new Set(inMonth.map((entry) => entry.card))]

  return (
    <div className="stack" data-testid="lab-billing-view">
      <LabBanner />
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
        <SectionHeader title="按扣款对象汇总" detail="同一示例标签下的当月合计。" />
        {cards.length === 0 ? (
          <EmptyState title="本月没有预计扣费" />
        ) : (
          <ul className="material-list">
            {cards.map((card) => (
              <li key={card}>
                <div className="material-row">
                  <span className="object-name">{card}</span>
                  <span className="object-count">
                    {sumByCurrency(inMonth.filter((entry) => entry.card === card))
                      .map(([currency, total]) => `${currency} ${total}`)
                      .join(' · ')}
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
                    {Number(entry.date.slice(5, 7))}月{Number(entry.date.slice(8))}日 · {entry.card}{' '}
                    · {entry.currency} {entry.price}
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
                    {cost.card} · {cost.cycle} · {cost.currency} {cost.price}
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

function EventLine({ event, today }: { event: LabAgendaItem; today: string }): ReactNode {
  const { markDone } = useLab()
  const delta = Math.round((Date.parse(event.date) - Date.parse(today)) / 86_400_000)
  const when =
    delta === 0
      ? '今天'
      : delta === 1
        ? '明天'
        : `${Number(event.date.slice(5, 7))}月${Number(event.date.slice(8))}日`
  return (
    <div className="material-row event-line">
      <span className="object-name">{event.title}</span>
      <span className="object-meta">
        {event.owner}
        <span className={`when ${delta <= 1 ? 'urgent' : ''}`}>{when}</span>
        <button type="button" className="text-btn" onClick={() => markDone(event.id)}>
          标记已核对
        </button>
      </span>
    </div>
  )
}

export function LabAgendaView(): ReactNode {
  const { state } = useLab()
  const [offset, setOffset] = useState(0)
  const [adding, setAdding] = useState(false)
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

  const exportIcs = (): void => {
    const { ics } = buildAnonymousIcs(agenda, new Date())
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'PDIG-lab.ics'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 3000)
  }

  return (
    <div className="stack" data-testid="lab-agenda-view">
      <LabBanner />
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
            const due = inMonth.some((event) => event.date === date)
            return (
              <span
                key={date}
                className={`calendar-day ${due ? 'due' : ''} ${day === todayDay ? 'now' : ''}`}
              >
                {day}
              </span>
            )
          })}
        </div>
      </section>

      <section className="panel">
        <SectionHeader
          title={`本月日程 · ${inMonth.length}`}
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
                <EventLine event={event} today={today} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <SectionHeader
          title="提醒设置（预览）"
          detail="只展示通知形态，不请求系统权限、不发送通知。"
        />
        <div className="material-row">
          <span className="object-name">日程提醒</span>
          <span className="object-meta">每天 09:00 合并提醒 · 你有待核对的日程，请解锁查看。</span>
        </div>
        <p className="form-note">到期前提醒的提前量、锁屏预览与系统提醒的接线随实验室后续接入。</p>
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
    </div>
  )
}

export function LabTrashView(): ReactNode {
  const { state, restoreCost, clearAll } = useLab()
  const trashed = state.costs.filter((cost) => cost.trash === true)
  return (
    <div className="stack" data-testid="lab-trash-view">
      <LabBanner />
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
      <section className="panel">
        <SectionHeader title="维护登记（示例）" />
        {state.records.length === 0 ? (
          <EmptyState title="还没有登记" detail="充值与保号登记在对象详情页的实验室区。" />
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
