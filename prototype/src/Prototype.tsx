import { useState, useRef, useEffect, type ReactNode, type CSSProperties } from 'react'
import * as I from 'lucide-react'
import {
  MobileScroll,
  BottomSheet,
  Carousel,
  KeyboardInput,
  useKeyboard,
  useKeyboardInsets,
  useMobileDevice,
  useScreenPortal,
} from './mobile'
import catalog from './catalog.json'
import {
  objects,
  types,
  regions,
  links,
  initialCosts,
  initialDates,
  initialPlans,
  today,
  fmt,
  monthAt,
  uid,
  simulate,
  routes,
  costsByMonth,
  edge,
  validDate,
  type Edge,
  type Item,
  type Plan,
  type Cost,
  type EventRow,
} from './model'

const tabs = ['现在', '基础设施', '变更', '记录', '我']
const nav = [I.House, I.Layers3, I.ArrowRightLeft, I.History, I.UserRound]
const icons: Record<string, I.LucideIcon> = {
  银行卡: I.CreditCard,
  手机号: I.CardSim,
  账户: I.CircleUserRound,
  邮箱: I.Mail,
  设备: I.Smartphone,
  服务: I.Boxes,
}
const colors = ['blue', 'green', 'purple', 'amber', 'sky', 'pink']
const names: Record<string, string> = { cm: '招行信用卡', ic: '工行储蓄卡', hs: '汇丰信用卡' }
const tones = ['朱砂', '深海', '紫藤', '松石', '星球']
const scenarios = [
  '更换银行卡',
  '注销银行卡',
  '更换手机号',
  '停用手机号',
  '更换邮箱',
  '遗失设备',
  '多项同时失效',
  '银行卡到期',
]
const caps = ['支付', '验证', '找回', '通知']
const kinds = ['注册', '登录', '找回', '银行预留', '通知']
const defaultReviews = [
  edge('cm', 'drive', '支付', '待核对', '订阅扣款'),
  edge('hk', 'gmail', '找回', '待核对', '找回密码'),
]
const initialLog = [
  '添加了日本旅行 eSIM',
  '核对了微信的付款来源',
  '建立换卡计划',
  '导入示例账单，发现 2 条关联',
]
const skins = ['none', 'hue-rotate(225deg)', 'hue-rotate(288deg)', 'hue-rotate(177deg)']
const price = (n: number) => n.toFixed(2)
const dshort = (d: string) => Number(d.slice(5, 7)) + '月' + Number(d.slice(8)) + '日'
const timeTo = (d: string) => Math.floor((Date.parse(d) - Date.parse(today)) / 86400000)
const pickColor = (i: number) => colors[i % colors.length]
type Route = { title: string; id?: string }
type Data = Record<string, string>
type Sheet = { title: string; kind: string; id?: string }
const sum = (costs: Cost[]) =>
  Object.entries(
    costs.reduce<Record<string, number>>((r, c) => {
      r[c.currency] = (r[c.currency] || 0) + Math.round(+c.price * 100)
      return r
    }, {}),
  )
    .map(([k, n]) => k + ' ' + price(n / 100))
    .join('   ·   ')

const selectList = (values: string[]) => values.map((x) => [x, x])
function Glyph({ icon: Icon, tone = 'blue' }: { icon: I.LucideIcon; tone?: string }) {
  return (
    <span className={'glyph ' + tone}>
      <Icon size={21} strokeWidth={1.9} />
    </span>
  )
}
function Section({ title, more, action }: { title: string; more?: string; action?: () => void }) {
  return (
    <div className="sect">
      <h3>{title}</h3>
      {action && (
        <button onClick={action}>
          {more || '全部'}
          <I.ChevronRight size={15} />
        </button>
      )}
    </div>
  )
}
function Line({
  title,
  sub,
  icon,
  tone,
  end,
  act,
}: {
  title: ReactNode
  sub?: ReactNode
  icon?: I.LucideIcon
  tone?: string
  end?: ReactNode
  act?: () => void
}) {
  const inside = (
    <>
      {icon && <Glyph icon={icon} tone={tone} />}
      <span className="grow">
        <b>{title}</b>
        {sub && <small>{sub}</small>}
      </span>
      {end}
      {act && <I.ChevronRight className="chev" size={16} />}
    </>
  )
  return act ? (
    <button className="line" onClick={act}>
      {inside}
    </button>
  ) : (
    <div className="line">{inside}</div>
  )
}
function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <I.Inbox size={31} />
      {children}
    </div>
  )
}
function Chips({
  values,
  value,
  on,
}: {
  values: string[]
  value: string
  on: (v: string) => void
}) {
  return (
    <Carousel className="chips" contentClassName="chipline">
      {values.map((v) => (
        <button key={v} className={v === value ? 'on' : ''} onClick={() => on(v)}>
          {v}
        </button>
      ))}
    </Carousel>
  )
}
const tag = (s: string, tone = 'blue') => <span className={'tag ' + tone}>{s}</span>
function Switch({ value, act, label }: { value: boolean; act: () => void; label: string }) {
  return (
    <button
      role="switch"
      aria-label={label}
      aria-checked={value}
      onClick={act}
      className={'toggle ' + (value ? 'yes' : '')}
    >
      <span />
    </button>
  )
}
function CardArt({ item, mask, mini = false }: { item: Item; mask: boolean; mini?: boolean }) {
  const skin = item.skin ?? 0,
    card = item.type === '银行卡'
  return (
    <div className={'art ' + (mini ? 'mini' : '') + (card ? '' : ' sim')}>
      <img
        alt=""
        src={skin === 4 ? '/earth.png' : '/silk.png'}
        style={{ filter: skin === 4 ? 'brightness(.58)' : skins[skin] }}
      />
      <div>
        <b>{mask ? '已遮蔽' : item.name}</b>
        {card ? (
          <I.Wifi size={mini ? 12 : 23} style={{ transform: 'rotate(90deg)' }} />
        ) : (
          <I.Radio size={mini ? 12 : 23} />
        )}
      </div>
      {card ? (
        <I.Cpu className="chip" size={mini ? 13 : 32} />
      ) : (
        <I.CardSim size={mini ? 12 : 34} />
      )}
      <div>
        <strong>
          {mask ? '•••• ••••' : card ? '••••  ••••  ••••  ' + item.sub.slice(-4) : item.sub}
        </strong>
      </div>
      {!mini && (
        <div>
          <span>{mask ? '••••' : item.extra?.昵称 || item.extra?.用途 || item.region}</span>
          <span>{card ? item.sub.split(' · ')[0] : item.extra?.卡类型}</span>
        </div>
      )}
    </div>
  )
}

export default function Prototype() {
  const [target, setTarget] = useState(''),
    [stage, setStage] = useState('过渡期')
  const [sorting, setSorting] = useState(false)
  const [stack, setStack] = useState<Route[]>([{ title: '现在' }])
  const { title: page, id = '' } = stack.at(-1)!
  const tab = tabs.includes(page)
    ? page
    : types.includes(page) ||
        ['资产详情', '关系图', '地区总览', '地区资产', '外观', '薄弱点', '选择来源'].includes(page)
      ? '基础设施'
      : ['模拟变更', '影响分析', '变更计划'].includes(page)
        ? '变更'
        : stack
            .slice()
            .reverse()
            .find((s) => tabs.includes(s.title))!.title
  const [sheet, setSheet] = useState<Sheet | null>(null),
    [form, setForm] = useState<Data>({}),
    [error, setError] = useState('')
  const [items, setItems] = useState(objects),
    [edges, setEdges] = useState(links),
    [plans, setPlans] = useState(initialPlans),
    [costs, setCosts] = useState(initialCosts)
  const [dates, setDates] = useState(initialDates),
    [reviews, setReviews] = useState(defaultReviews)
  const [history, setHistory] = useState(initialLog),
    [mask, setMask] = useState(false),
    [alerts, setAlerts] = useState(true)
  const [query, setQuery] = useState(''),
    [filter, setFilter] = useState('全部'),
    [month, setMonth] = useState(0)
  const [picked, setPicked] = useState<string[]>([]),
    [modes, setModes] = useState<string[]>([]),
    [scenario, setScenario] = useState(scenarios[0])
  const [batch, setBatch] = useState<string[]>([]),
    [toast, setToast] = useState(''),
    [done, setDone] = useState<string[]>([])
  const [imported, setImported] = useState<string[]>([]),
    [lead, setLead] = useState('提前 1 天'),
    [locked, setLocked] = useState(false)
  const [trashCosts, setTrashCosts] = useState<Cost[]>([])
  const snapshot = {
    items,
    edges,
    plans,
    costs,
    dates,
    reviews,
    history,
    done,
    imported,
    trashCosts,
  }
  const [backup, setBackup] = useState<typeof snapshot | null>(null)
  const timer = useRef(0)
  const keyboard = useKeyboard(),
    { bottomInset } = useKeyboardInsets(),
    { device } = useMobileDevice()
  const { screenRef } = useScreenPortal()
  // Browser focus can scroll an overflow-hidden ancestor when the keyboard closes.
  // Keep scrolling confined to the page and its sheets, including on device switches.
  useEffect(() => {
    const screen = screenRef.current
    if (!screen) return
    const align = () => {
      if (screen.scrollTop) screen.scrollTop = 0
    }
    align()
    screen.addEventListener('scroll', align)
    return () => screen.removeEventListener('scroll', align)
  }, [screenRef, device.id])
  const go = (title: string, id?: string) => {
    keyboard.hide()
    setSheet(null)
    setQuery('')
    setFilter('全部')
    setToast('')
    setSorting(false)
    setMonth(0)
    setStack((old) => [...old, { title, id }])
  }
  const back = () => {
    keyboard.hide()
    setToast('')
    setQuery('')
    setFilter('全部')
    setStack((s) => (s.length > 1 ? s.slice(0, -1) : s))
  }
  const show = (title: string, kind: string, id?: string, data: Data = {}) => {
    keyboard.hide()
    if (mask && !['reset'].includes(kind)) {
      setSheet({ title: '已遮蔽', kind: 'mask' })
      return
    }
    setError('')
    setForm(data)
    setBatch([])
    setSheet({ title, kind, id })
  }
  const say = (s: string) => {
    setToast(s)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(''), 2200)
  }
  const record = (s: string) => {
    setHistory((h) => [s, ...h])
    setSheet(null)
    say(s)
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !sheet && !locked) back()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [sheet, locked])
  const item = (k: string) => items.find((i) => i.id === k)!
  const showName = (k: string) =>
    mask
      ? '已遮蔽'
      : names[k] && objects.find((o) => o.id === k)?.name === item(k)?.name
        ? names[k]
        : item(k)?.name || k
  const sub = (i: Item) => (mask ? '•••• ••••' : i.sub)
  const detail = (k: string) => go('资产详情', k)
  const alive = items.filter((i) => !i.trash)
  const active = edges.filter(
    (e) => alive.some((i) => i.id === e.from) && alive.some((i) => i.id === e.to),
  )
  const peers = (k: string) => active.filter((e) => e.from === k || e.to === k)
  const count = (t: string) => alive.filter((i) => i.type === t).length
  const me = item(id)
  const costsNow = costsByMonth(costs, monthAt(month))
  const events: EventRow[] = [
    ...dates,
    ...Array.from({ length: 12 }, (_, j) => costsByMonth(costs, monthAt(j)))
      .flat()
      .map((c) => ({ id: c.id + c.date, owner: c.card, title: c.name + '续费', date: c.date })),
    ...costs
      .filter((c) => c.trial)
      .map((c) => ({
        id: c.id + 'trial',
        title: c.name + '试用到期',
        owner: c.card,
        date: c.trial!,
      })),
  ]
    .filter((d) => !item(d.owner)?.trash && d.date >= today && !done.includes(d.id))
    .sort((a, b) => a.date.localeCompare(b.date))
  const start = (s: string, k?: string) => {
    setTarget('')
    setStage('过渡期')
    setScenario(s)
    setPicked(k ? [k] : [])
    setModes(s.includes('卡') ? ['支付'] : s.includes('同时') ? caps : ['验证', '找回', '通知'])
    go('模拟变更')
  }
  const impact = simulate(active, picked, modes)
  const remaining = plans.filter((p) => !p.closed)
  const viewPlan = (p: Plan) => go('变更计划', p.id)
  const btn = (label: string, act: () => void, secondary = false, disabled = false) => (
    <button className={'cta ' + (secondary ? 'second' : '')} onClick={act} disabled={disabled}>
      {label}
    </button>
  )
  const toggle = (ids: string[], key: string) =>
    ids.includes(key) ? ids.filter((i) => i !== key) : [...ids, key]
  const switchMask = () => {
    setMask(!mask)
    setSheet(null)
    setToast('')
  }
  const field = (key: string, label: string, options?: string[][], placeholder?: string) => (
    <label className="field" key={key}>
      <span>{label}</span>
      {options ? (
        <select
          value={form[key] || ''}
          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        >
          <option value="">请选择</option>
          {options.map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
      ) : (
        <KeyboardInput
          autoComplete="off"
          value={form[key] || ''}
          maxLength={40}
          placeholder={placeholder || '请输入' + label}
          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
          onBlur={() => keyboard.hide()}
        />
      )}
    </label>
  )
  const options = (type?: string) =>
    alive
      .filter((i) => !type || i.type === type)
      .map((i) => [i.id, showName(i.id) + ' · ' + sub(i).slice(-4)])
  const addAsset = (type: string) =>
    show('添加' + type, 'add', type, { region: regions[0], 卡类型: '实体 SIM' })
  const addSub = (c?: Cost, k?: string) =>
    show(
      c ? '编辑订阅' : '添加订阅',
      'cost',
      c?.id,
      c ? { ...c } : { start: today, cycle: '每月', currency: 'CNY', card: k || 'cm' },
    )
  const setLink = (k: string) =>
    show('批量建立关系', 'link', k, {
      kind: item(k).type === '手机号' ? '验证' : '支付',
      purpose: item(k).type === '手机号' ? '登录' : '直接扣款',
    })
  const addDate = (k?: string) =>
    show('添加日程', 'date', k, { date: '2026-12-20', owner: k || 'hk', title: '号码保号' })
  const restore = (i: Item) => {
    setItems(items.map((x) => (x.id === i.id ? { ...x, trash: false } : x)))
    record('已恢复' + i.name)
  }
  const asset = (i: Item) => (
    <button key={i.id} className="line asset" onClick={() => detail(i.id)}>
      {i.type === '银行卡' ? (
        <CardArt item={i} mask={mask} mini />
      ) : (
        <Glyph icon={icons[i.type]} tone={pickColor(types.indexOf(i.type))} />
      )}
      <span className="grow">
        <b>{mask ? '已遮蔽' : i.name}</b>
        <small>{sub(i)}</small>
      </span>
      <span className="faint">{i.extra?.卡类型 || i.region}</span>
      <I.ChevronRight className="chev" size={16} />
    </button>
  )
  const eventLine = (ev: EventRow) => {
    const i = item(ev.owner),
      delta = timeTo(ev.date)
    return (
      <Line
        key={ev.id}
        title={mask ? '维护提醒' : ev.title}
        sub={mask ? '••••' : (i.id === 'cm' ? '招商银行' : i.name) + ' · ' + i.sub.slice(-4)}
        icon={
          ev.title.includes('保号')
            ? I.CardSim
            : ev.title.includes('音乐')
              ? I.Music2
              : ev.title.includes('还款')
                ? I.CreditCard
                : ev.title.includes('云')
                  ? I.Cloud
                  : I.CalendarDays
        }
        tone={
          ev.title.includes('保号')
            ? 'green'
            : ev.title.includes('音乐')
              ? 'pink'
              : ev.title.includes('还款')
                ? 'blue'
                : 'purple'
        }
        end={
          <span className={'when ' + (delta <= 1 ? 'urgent' : '')}>
            {delta === 0 ? '今天' : delta === 1 ? '明天' : dshort(ev.date)}
          </span>
        }
        act={() => show('日程详情', 'event', ev.id)}
      />
    )
  }
  const planCard = (p: Plan) => {
    const n = p.state.filter((s) => s === 2).length
    return (
      <button className="plan panel" key={p.id} onClick={() => viewPlan(p)}>
        <div className="flex">
          {item(p.ids[0])?.type === '银行卡' ? (
            <CardArt item={item(p.ids[0])} mask={mask} mini />
          ) : (
            <Glyph icon={I.Route} />
          )}
          <span className="grow">
            <b>{mask ? '变更计划' : p.title}</b>
            <small>{p.closed ? '已完成' : '已验证 ' + n + ' / ' + p.steps.length + ' 项'}</small>
          </span>
          <I.ChevronRight size={17} />
        </div>
        <div className="track">
          <i style={{ width: (100 * n) / p.steps.length + '%' }} />
        </div>
      </button>
    )
  }
  const world = (
    <div className="world">
      <button aria-label="查看全部地区" className="atlas" onClick={() => go('地区总览')}>
        <img src="/earth.png" draggable={false} alt="亚洲地区地球视图" />
      </button>
      {regions.map((r, j) => (
        <button key={r} className={'pin p' + j} onClick={() => go('地区资产', r)}>
          <I.MapPin size={13} strokeWidth={2.5} />
          {r}
          <b>{alive.filter((i) => i.region === r).length}</b>
        </button>
      ))}
    </div>
  )
  const quick = (
    <div className="stats panel">
      {['银行卡', '手机号', '账户'].map((type, j) => {
        const Icon = icons[type]
        return (
          <button key={type} onClick={() => go(type)}>
            <span>
              <Icon size={17} color={['#2769ec', '#009774', '#7d57d1'][j]} />
              {type}
            </span>
            <strong>
              {mask ? '••' : count(type)}
              <I.ChevronRight size={15} />
            </strong>
          </button>
        )
      })}
    </div>
  )
  const agenda = (n: number) => (
    <div className="panel">
      {events.slice(0, n).map(eventLine)}
      {!events.length && <Empty>当前没有待办</Empty>}
    </div>
  )
  const home = (
    <>
      {world}
      <div className="pad lift">
        {quick}
        <Section title="近期日程" more="全部日程" action={() => go('日程')} />
        {agenda(3)}
        <Section title="进行中的变更" more="发起变更" action={() => go('变更')} />
        {remaining.length ? remaining.map(planCard) : btn('模拟一次变更', () => go('变更'), true)}
        <Section title="待核对" />
        <div className="panel">
          <Line
            title="账单发现的关联"
            sub="核对后才会出现在关系图里"
            icon={I.ScanLine}
            tone="amber"
            end={tag(reviews.length + ' 项', 'amber')}
            act={() => go('待核对')}
          />
        </div>
      </div>
    </>
  )
  const sections = (
    <>
      <div className="panel">
        {types.map((t, i) => (
          <Line
            key={t}
            title={t}
            icon={icons[t]}
            tone={pickColor(i)}
            end={<span className="faint">{count(t)}</span>}
            act={() => go(t)}
          />
        ))}
      </div>
      <Section title="关联与维护" />
      <div className="panel">
        <Line
          title="关系图"
          icon={I.Network}
          sub={active.length + ' 条已确认关系'}
          act={() => go('关系图', 'cm')}
        />
        <Line
          title="订阅与费用"
          icon={I.ReceiptText}
          tone="purple"
          end={tag(costs.length + ' 项', 'purple')}
          act={() => go('订阅与费用')}
        />
        <Line title="薄弱点与备用路径" icon={I.ShieldCheck} tone="amber" act={() => go('薄弱点')} />
        <Line title="批量建立关系" icon={I.Link2} tone="green" act={() => go('选择来源')} />
      </div>
    </>
  )
  const infra = (
    <>
      <button className="mapLink" onClick={() => go('地区总览')}>
        <img src="/earth.png" alt="" />
        <span>
          <b>全球资产</b>
          <small>
            {regions.length} 个地区 · {alive.length} 项资产
          </small>
        </span>
        <I.ArrowUpRight size={23} />
      </button>
      <Section title="我的资产" action={() => show('快速添加', 'plus')} more="添加" />
      {sections}
    </>
  )
  const searchBox = (
    <label className="search">
      <I.Search size={18} />
      <KeyboardInput
        placeholder="搜索名称、尾号或账单别名"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onBlur={() => keyboard.hide()}
      />
      {query && (
        <button onClick={() => setQuery('')}>
          <I.X size={15} />
        </button>
      )}
    </label>
  )
  function listing() {
    const list = alive
      .filter((i) =>
        types.includes(page) ? i.type === page : page === '地区资产' ? i.region === id : true,
      )
      .filter((i) => filter === '全部' || i.region === filter || i.type === filter)
      .filter((i) =>
        [i.name, i.sub, i.extra?.账单别名]
          .join(' ')
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      )
    return (
      <>
        {searchBox}
        <Chips
          values={['全部', ...(types.includes(page) ? regions : types)]}
          value={filter}
          on={setFilter}
        />
        <Section
          title={list.length + ' 项' + (page === '地区资产' ? id : '')}
          more={sorting ? '完成排序' : types.includes(page) ? '调整顺序' : '添加'}
          action={() => (types.includes(page) ? setSorting(!sorting) : show('快速添加', 'plus'))}
        />
        {sorting ? (
          <SortList
            list={list}
            update={(next) => {
              let n = 0
              setItems(items.map((o) => (list.includes(o) ? next[n++] : o)))
            }}
          />
        ) : (
          <>
            {types.includes(page) && (
              <button className="text" onClick={() => addAsset(page)}>
                <I.Plus size={15} />
                添加{page}
              </button>
            )}
            {page === '银行卡' || page === '手机号' ? (
              list.map((i) => (
                <button className="fullCard" key={i.id} onClick={() => detail(i.id)}>
                  <CardArt item={i} mask={mask} />
                  <div className="spread">
                    <span>
                      {i.region} · {peers(i.id).length} 项关联
                    </span>
                    <span>
                      查看详情 <I.ChevronRight size={14} />
                    </span>
                  </div>
                </button>
              ))
            ) : (
              <div className="panel">{list.map(asset)}</div>
            )}
            {!list.length && <Empty>没有符合条件的资产</Empty>}
          </>
        )}
      </>
    )
  }
  function assetPage(i: Item) {
    const card = i.type === '银行卡',
      phone = i.type === '手机号',
      money = costs.filter((c) => c.card === id)
    const info = Object.entries(i.extra || {})
    const slots = alive.filter((o) => o.extra?.设备 === i.name)
    const relevant = events.filter((ev) => ev.owner === id)
    return (
      <>
        {card || phone ? (
          <CardArt item={i} mask={mask} />
        ) : (
          <div className="panel">
            <Line title={i.name} sub={sub(i)} icon={icons[i.type]} />
          </div>
        )}
        <div className="tools">
          <button onClick={() => go('关系图', id)}>
            <I.Network />
            查关联
          </button>
          <button onClick={() => setLink(id)}>
            <I.Link2 />
            加绑定
          </button>
          <button
            onClick={() =>
              start(
                card
                  ? scenarios[1]
                  : phone
                    ? scenarios[2]
                    : i.type === '邮箱'
                      ? scenarios[4]
                      : i.type === '设备'
                        ? scenarios[5]
                        : scenarios[6],
                id,
              )
            }
          >
            <I.ArrowRightLeft />
            模拟变更
          </button>
          {(card || phone) && (
            <button onClick={() => go('外观', id)}>
              <I.Palette />
              换外观
            </button>
          )}
        </div>
        {phone && (
          <div className="actions">
            {btn('登记充值', () => show('登记充值', 'charge', id), true)}
            {btn('完成保号', () => show('完成保号', 'keep', id, { date: '2027-01-15' }))}
          </div>
        )}
        {card && (
          <div className="actions">
            {btn('更换银行卡', () => start(scenarios[0], id), true)}
            {btn('模拟注销', () => start(scenarios[1], id))}
          </div>
        )}
        <Section
          title={phone ? 'SIM 与套餐' : '资产资料'}
          more="编辑"
          action={() =>
            show('编辑资料', 'edit', id, { ...i.extra, name: i.name, region: i.region })
          }
        />
        <div className="panel facts">
          <Line title="地区" end={i.region} />
          {info.map(([k, v]) => (
            <Line key={k} title={k} end={mask ? '••••' : v} />
          ))}
        </div>
        {i.type === '设备' && (
          <>
            <Section title="设备槽位" />
            <div className="panel">
              {slots.length ? slots.map(asset) : <Empty>尚未配置 SIM</Empty>}
            </div>
          </>
        )}
        <Section
          title={'关联 · ' + peers(id).length}
          more="关系图"
          action={() => go('关系图', id)}
        />
        <div className="panel">
          {peers(id).map((e, j) => (
            <Line
              key={j}
              title={showName(e.from === id ? e.to : e.from)}
              sub={(e.from === id ? '用于' : '依赖') + ' · ' + e.purpose}
              end={tag(e.kind)}
              act={() => detail(e.from === id ? e.to : e.from)}
            />
          ))}
          {!peers(id).length && <Empty>尚未记录关联</Empty>}
        </div>
        {card && (
          <>
            <Section title="订阅" more="添加" action={() => addSub(undefined, id)} />
            <div className="panel">
              {money.map((c) => (
                <Line
                  key={c.id}
                  title={c.name}
                  sub={c.cycle}
                  end={mask ? '•••' : c.currency + ' ' + c.price}
                  act={() => addSub(c)}
                />
              ))}
              {!money.length && <Empty>暂无订阅</Empty>}
            </div>
          </>
        )}
        <Section title="日程" more="添加" action={() => addDate(id)} />
        <div className="panel">
          {relevant.slice(0, 3).map(eventLine)}
          {!relevant.length && <Empty>暂无日程</Empty>}
        </div>
        {phone && btn('查看充值与保号记录', () => go('记录'), true)}
        <button className="dangerLink" onClick={() => show('移至回收站', 'remove', id)}>
          移至回收站
        </button>
      </>
    )
  }

  function graph() {
    const paths = [...routes(active, id, true), ...routes(active, id, false)]
    return (
      <>
        <div className="panel">{asset(me)}</div>
        <p>点选节点切换视角。箭头从提供能力的资产指向使用它的对象。</p>
        {paths.length > 0 && (
          <>
            <Section title="付款路径" />
            {paths.map((path, j) => (
              <div className="panel path" key={j}>
                {path.map((k, n) => (
                  <div key={k}>
                    {n !== 0 && <I.ArrowRight size={16} />}
                    <button
                      className={k === id ? 'central' : ''}
                      onClick={() => (k === id ? detail(k) : go('关系图', k))}
                    >
                      <Glyph
                        icon={icons[item(k).type]}
                        tone={pickColor(types.indexOf(item(k).type))}
                      />
                      {showName(k)}
                    </button>
                  </div>
                ))}
              </div>
            ))}
          </>
        )}
        <Section title="直接关联" more="添加绑定" action={() => setLink(id)} />
        <div className="panel">
          {peers(id).map((e, i) => (
            <Line
              key={i}
              title={showName(e.from) + ' → ' + showName(e.to)}
              sub={e.kind + ' · ' + e.purpose}
              end={tag(e.mode, e.mode === '待核对' ? 'amber' : 'blue')}
              act={() => show('查看关联', 'edge', String(edges.indexOf(e)))}
            />
          ))}
          {!peers(id).length && <Empty>暂无已确认关系</Empty>}
        </div>
        {btn('模拟这项资产失效', () => start(scenarios[6], id))}
      </>
    )
  }
  function change() {
    return (
      <>
        <div className="callout">
          <I.Route size={30} />
          <h2>准备换卡，还是换号？</h2>
          <p>先模拟影响，再逐项迁移和验证。你的真实账户不会发生变化。</p>
        </div>
        <Section title="选择场景" />
        <div className="panel">
          {scenarios.map((s, j) => (
            <Line
              title={s}
              icon={
                [
                  I.CreditCard,
                  I.WalletCards,
                  I.CardSim,
                  I.Smartphone,
                  I.Mail,
                  I.MonitorSmartphone,
                  I.Layers3,
                  I.CalendarDays,
                ][j]
              }
              tone={pickColor(j)}
              key={s}
              act={() => start(s)}
            />
          ))}
        </div>
        <Section title="我的计划" />
        {plans.map(planCard)}
      </>
    )
  }
  function simulatePage() {
    const type = scenario.includes('卡')
      ? '银行卡'
      : scenario.includes('号')
        ? '手机号'
        : scenario.includes('邮箱')
          ? '邮箱'
          : scenario.includes('设备')
            ? '设备'
            : ''
    const multi = !type
    return (
      <>
        <h2>{scenario}</h2>
        <p>
          {multi
            ? '同时选中多个对象，按勾选的能力分别模拟。'
            : '选择准备变更的' + type + '。只分析已记录的关系。'}
        </p>
        <div className="panel">
          {alive
            .filter((o) => multi || o.type === type)
            .map((o) => (
              <Line
                key={o.id}
                title={showName(o.id)}
                sub={sub(o)}
                icon={icons[o.type]}
                tone={pickColor(types.indexOf(o.type))}
                end={<Mark yes={picked.includes(o.id)} />}
                act={() => {
                  setTarget('')
                  setPicked(multi ? toggle(picked, o.id) : [o.id])
                }}
              />
            ))}
        </div>
        {scenario.startsWith('更换') && picked.length > 0 && (
          <>
            <Section title="替代方式" />
            <div className="choices">
              {alive
                .filter((i) => i.type === type && !picked.includes(i.id))
                .map((i) => (
                  <button
                    key={i.id}
                    className={target === i.id ? 'on' : ''}
                    onClick={() => setTarget(i.id)}
                  >
                    {showName(i.id)} · {i.sub.slice(-4)}
                  </button>
                ))}
              <button className={!target ? 'on' : ''} onClick={() => setTarget('')}>
                稍后决定
              </button>
            </div>
            <Section title="迁移预览" />
            <Chips values={['当前', '过渡期', '变更后']} value={stage} on={setStage} />
            <div className="panel reason">
              <b>
                {stage === '当前'
                  ? showName(picked[0])
                  : (stage === '过渡期' ? showName(picked[0]) + ' → ' : '') +
                    (target ? showName(target) : '待选择新方式')}
              </b>
              <p>
                {stage === '当前'
                  ? '当前有 ' + peers(picked[0]).length + ' 项已记录关联。'
                  : stage === '过渡期'
                    ? '先保留旧方式。绑定并验证新方式后，再考虑停用旧方式。'
                    : '这是计划预览。完成验证前，原有关系不会自动转移。'}
              </p>
            </div>
          </>
        )}
        <Section title="模拟停用的能力" />
        <div className="choices">
          {caps.map((k) => (
            <button
              className={modes.includes(k) ? 'on' : ''}
              key={k}
              onClick={() => setModes(toggle(modes, k))}
            >
              {modes.includes(k) && <I.Check size={14} />}
              {k}
            </button>
          ))}
        </div>
        {btn(
          '查看影响' + (multi ? ' · ' + picked.length + ' 项' : ''),
          () => go('影响分析'),
          false,
          !picked.length || !modes.length,
        )}
      </>
    )
  }
  function makePlan() {
    const previous = remaining.find(
      (p) =>
        p.ids.length === picked.length &&
        p.ids.every((k) => picked.includes(k)) &&
        (p.title.startsWith(scenario + ' · ') || (scenario === '更换银行卡' && p.id === 'p1')),
    )
    if (previous) {
      viewPlan(previous)
      say('已继续现有计划')
      return
    }
    const p: Plan = {
      id: uid(),
      ids: [...picked],
      title: scenario + ' · ' + picked.map((k) => names[k] || item(k).name).join('、'),
      steps: [
        target ? '确认' + showName(target) + '可用' : '确认替代方式可用',
        ...impact.map(
          (r) =>
            (r.status === '必须处理' ? '迁移' : '核对') + item(r.id).name + '的' + r.kind + '方式',
        ),
        '复查未记录的绑定与旧资产状态',
      ],
      state: Array(impact.length + 2).fill(0),
    }
    setPlans([p, ...plans])
    viewPlan(p)
    record('已创建新的变更计划')
  }
  function report() {
    return (
      <>
        <div className="callout">
          <span>{scenario} · 仅模拟</span>
          <h2>{picked.map(showName).join('、')}</h2>
          <p>
            {modes.join(' / ')} · {impact.length} 项下游影响
          </p>
          <div className="spread">
            {['必须处理', '需要核对', '仍有备用'].map((s, i) => (
              <div key={s} className={'counter ' + ['pink', 'amber', 'green'][i]}>
                <strong>{impact.filter((r) => r.status === s).length}</strong>
                {s}
              </div>
            ))}
          </div>
        </div>
        <Section title="处理顺序" more="修改条件" action={back} />
        {!impact.length && <Empty>未发现已记录的下游影响。请先核对未记录的绑定。</Empty>}
        {impact.map((r) => (
          <div className="panel reason" key={r.id + r.kind}>
            <div className="spread">
              <b>
                {showName(r.id)} · {r.kind}
              </b>
              {tag(
                r.status,
                r.status === '仍有备用' ? 'green' : r.status === '必须处理' ? 'pink' : 'amber',
              )}
            </div>
            <p>
              {r.sources.map(showName).join('、')} → {showName(r.id)}
            </p>
            <p>{r.why}</p>
            {picked.map((k) => {
              const next = simulate(
                active,
                picked.filter((x) => x !== k),
                modes,
              ).find((n) => n.id === r.id && n.kind === r.kind)
              return (
                <small key={k}>
                  仅恢复{showName(k)}后 · {next?.status || '不再列为受影响'}
                </small>
              )
            })}
            <button className="text" onClick={() => go('关系图', r.id)}>
              查看路径 <I.ArrowRight size={14} />
            </button>
          </div>
        ))}
        <p>模拟只反映记录的关系，不保证现实中没有遗漏。</p>
        {btn('生成处理清单', makePlan)}
      </>
    )
  }
  function planPage(p: Plan) {
    const verified = p.state.every((x) => x === 2)
    function update(i: number, n: number) {
      if (n !== 0 && i === p.steps.length - 1 && !p.state.slice(0, -1).every((v) => v === 2)) {
        say('先完成前面的迁移与验证')
        return
      }
      setPlans(
        plans.map((q) =>
          q.id === id
            ? {
                ...p,
                state: p.state.map((s, j) =>
                  i === j ? n : n === 0 && j === p.steps.length - 1 ? 0 : s,
                ),
              }
            : q,
        ),
      )
      record(['重新打开', '标记已处理', '已验证'][n] + ' · ' + p.steps[i])
    }
    return (
      <>
        <div className="callout">
          <span>{p.closed ? '已完成' : verified ? '等待收尾' : '进行中'}</span>
          <h2>{mask ? '变更计划' : p.title}</h2>
          <p>
            已验证 {p.state.filter((x) => x === 2).length} / {p.steps.length} 项
          </p>
          <div className="track">
            <i
              style={{
                width: (100 * p.state.filter((x) => x === 2).length) / p.steps.length + '%',
              }}
            />
          </div>
        </div>
        <Section title="迁移清单" />
        <p>在对应服务处理后标记，再验证新方式可用。</p>
        <div className="panel">
          {p.steps.map((s, i) => (
            <Line
              key={i}
              title={mask ? '待办 ' + (i + 1) : s}
              sub={['待处理', '已处理，等待验证', '已验证'][p.state[i]]}
              icon={[I.Circle, I.Clock3, I.CircleCheck][p.state[i]]}
              tone={['grey', 'amber', 'green'][p.state[i]]}
              end={
                !p.closed && (
                  <button className="text" onClick={() => update(i, (p.state[i] + 1) % 3)}>
                    {['标记处理', '确认验证', '重开'][p.state[i]]}
                  </button>
                )
              }
            />
          ))}
        </div>
        {!p.closed &&
          btn(
            verified ? '完成计划' : '全部验证后可完成',
            () => {
              setPlans(plans.map((q) => (q.id === id ? { ...q, closed: true } : q)))
              record('已完成 ' + p.title)
            },
            false,
            !verified,
          )}
      </>
    )
  }
  function monthControl() {
    return (
      <div className="month">
        <button aria-label="上个月" onClick={() => setMonth(month - 1)} disabled={month <= -12}>
          <I.ChevronLeft />
        </button>
        <b>{monthAt(month).replace('-', ' 年 ')} 月</b>
        <button aria-label="下个月" onClick={() => setMonth(month + 1)} disabled={month >= 11}>
          <I.ChevronRight />
        </button>
      </div>
    )
  }
  function billing() {
    return (
      <>
        {monthControl()}
        <div className="callout">
          <span>当月预计订阅 · 按原币</span>
          <div className="currencyList">
            {mask
              ? '••••'
              : costsNow.length
                ? sum(costsNow)
                    .split('   ·   ')
                    .map((total) => (
                      <span key={total}>
                        <small>{total.split(' ')[0]}</small>
                        <b>{total.split(' ')[1]}</b>
                      </span>
                    ))
                : '本月暂无扣费'}
          </div>
          <p>按首次扣费日和周期推算，未读取实际流水。</p>
        </div>
        <Section title="按卡汇总" />
        <div className="panel">
          {[...new Set(costsNow.map((c) => c.card))].map((k) => (
            <Line
              key={k}
              title={showName(k)}
              sub={mask ? '••••' : sum(costsNow.filter((c) => c.card === k))}
              icon={I.CreditCard}
              act={() => detail(k)}
            />
          ))}
        </div>
        <Section title="扣费时间线" />
        <div className="panel">
          {costsNow.map((c) => (
            <Line
              key={c.id + c.date}
              title={c.name}
              sub={dshort(c.date) + ' · ' + showName(c.card)}
              end={mask ? '••••' : c.currency + ' ' + price(+c.price)}
              act={() => addSub(c)}
            />
          ))}
          {!costsNow.length && <Empty>本月无预计扣费</Empty>}
        </div>
        <Section title="所有订阅" more="添加" action={() => addSub()} />
        <div className="panel">
          {costs.map((c) => (
            <Line
              key={c.id}
              title={c.name}
              sub={c.trial && c.trial >= today ? '试用至 ' + dshort(c.trial) : showName(c.card)}
              end={tag(c.cycle)}
              act={() => addSub(c)}
            />
          ))}
        </div>
      </>
    )
  }
  function exportDays() {
    const stamp =
      new Date().toISOString().replaceAll('-', '').replaceAll(':', '').slice(0, 15) + 'Z'
    const days = [...new Set(events.map((e) => e.date))]
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//PDIG//Demo//ZH',
      ...days.flatMap((d) => [
        'BEGIN:VEVENT',
        'UID:demo-' + d + '@pdig.invalid',
        'DTSTAMP:' + stamp,
        'DTSTART;VALUE=DATE:' + d.replaceAll('-', ''),
        'SUMMARY:示例维护提醒',
        'CLASS:PRIVATE',
        'END:VEVENT',
      ]),
      'END:VCALENDAR',
      '',
    ]
    const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' })),
      a = document.createElement('a')
    a.href = url
    a.download = 'PDIG-demo.ics'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 3000)
    record('已导出匿名示例日程')
  }
  function agendaPage() {
    const list = events.filter((e) => e.date.startsWith(monthAt(month)))
    return (
      <>
        {monthControl()}
        <div className="panel calendar">
          {'一二三四五六日'.split('').map((d) => (
            <b key={d}>{d}</b>
          ))}
          {Array.from(
            { length: (new Date(monthAt(month) + '-01T00:00Z').getUTCDay() + 6) % 7 },
            (_, j) => (
              <span key={'b' + j} />
            ),
          )}
          {Array.from({ length: new Date(Date.UTC(2026, month + 12, 0)).getUTCDate() }, (_, j) => {
            const d = monthAt(month) + '-' + fmt(j + 1),
              ev = list.find((x) => x.date === d)
            return (
              <button
                key={d}
                disabled={!ev}
                className={[today === d ? 'now' : '', ev ? 'due' : ''].join(' ')}
                onClick={() => ev && show('日程详情', 'event', ev.id)}
              >
                {j + 1}
              </button>
            )
          })}
        </div>
        <Section title={'本月日程 · ' + list.length} more="添加" action={() => addDate()} />
        <div className="panel">
          {list.map(eventLine)}
          {!list.length && <Empty>本月暂无待办</Empty>}
        </div>
        <div className="actions">
          {btn('提醒设置', () => go('提醒设置'), true)}
          {btn('导出日历', () => show('导出示例日历', 'ics'))}
        </div>
      </>
    )
  }
  const mePage = (
    <>
      <div className="panel">
        <Line
          title="我的数字生活"
          icon={I.Fingerprint}
          sub={alive.length + ' 项资产 · ' + active.length + ' 条关系'}
          act={() => go('基础设施')}
        />
      </div>
      <Section title="工作区" />
      <div className="panel">
        <Line title="数据源与导入" icon={I.FileUp} act={() => go('数据源')} />
        <Line
          title="待核对"
          icon={I.ClipboardCheck}
          end={tag(reviews.length + ' 项', 'amber')}
          tone="amber"
          act={() => go('待核对')}
        />
        <Line title="订阅与费用" icon={I.ReceiptText} tone="purple" act={() => go('订阅与费用')} />
        <Line title="提醒设置" icon={I.Bell} tone="green" act={() => go('提醒设置')} />
        <Line title="回收站" icon={I.Trash2} tone="grey" act={() => go('回收站')} />
      </div>
      <Section title="隐私与外观" />
      <div className="panel">
        <Line
          title="遮蔽敏感信息"
          icon={I.EyeOff}
          end={<Switch value={mask} label="遮蔽敏感信息" act={switchMask} />}
        />
        <Line
          title="锁定预览"
          icon={I.LockKeyhole}
          tone="purple"
          act={() => {
            setLocked(true)
            keyboard.hide()
          }}
        />
        <Line title="卡片与号码外观" icon={I.Palette} tone="pink" act={() => go('个性化')} />
        <Line
          title="备份与恢复"
          icon={I.ShieldCheck}
          tone="green"
          act={() => show('备份与恢复', 'backup')}
        />
      </div>
      <Section title="关于原型" />
      <div className="panel">
        <Line
          title="PDIG · 交互原型"
          sub="虚构数据，刷新即重置。请勿输入真实资料。"
          icon={I.Orbit}
          act={() => show('重置示例数据', 'reset')}
        />
      </div>
    </>
  )
  function screen(): ReactNode {
    if (types.includes(page) || ['搜索', '地区资产'].includes(page)) return listing()
    switch (page) {
      case '基础设施':
        return infra
      case '资产详情':
        return assetPage(me)
      case '日程':
        return agendaPage()
      case '订阅与费用':
        return billing()
      case '变更':
        return change()
      case '模拟变更':
        return simulatePage()
      case '影响分析':
        return report()
      case '变更计划':
        return planPage(plans.find((p) => p.id === id)!)
      case '关系图':
        return graph()
      case '我':
        return mePage
      case '外观':
        return (
          <Studio
            item={me}
            mask={mask}
            save={(skin) => {
              setItems(items.map((i) => (i.id === id ? { ...i, skin } : i)))
              back()
              record('已更新外观')
            }}
          />
        )
      case '个性化':
        return (
          <div className="panel">
            {alive
              .filter((i) => i.type === '银行卡' || i.type === '手机号')
              .map((i) => (
                <Line key={i.id} title={showName(i.id)} sub={sub(i)} act={() => go('外观', i.id)} />
              ))}
          </div>
        )
      case '选择来源':
        return (
          <>
            <p>选择一个提供支付、验证或找回方式的资产。</p>
            <div className="panel">
              {alive.map((i) => (
                <Line
                  key={i.id}
                  title={showName(i.id)}
                  sub={sub(i)}
                  icon={icons[i.type]}
                  act={() => setLink(i.id)}
                />
              ))}
            </div>
          </>
        )
      case '地区总览':
        return (
          <>
            {regions.map((r, j) => (
              <div key={r}>
                <Section
                  title={r}
                  action={() => go('地区资产', r)}
                  more={alive.filter((i) => i.region === r).length + ' 项'}
                />
                <div className="panel">
                  {alive
                    .filter((i) => i.region === r)
                    .slice(0, 3)
                    .map(asset)}
                </div>
              </div>
            ))}
          </>
        )
      case '记录':
        return (
          <>
            <Chips
              values={['全部', '变更计划', '活动记录', '充值与保号']}
              value={filter}
              on={setFilter}
            />
            {['全部', '变更计划'].includes(filter) && (
              <>
                <Section title="变更计划" />
                {plans.map(planCard)}
              </>
            )}
            {filter !== '变更计划' && (
              <>
                <Section title="活动记录" />
                <div className="panel">
                  {history
                    .filter((s) => filter !== '充值与保号' || /充值|保号/.test(s))
                    .map((s, j) => (
                      <Line
                        key={j}
                        title={mask ? '操作记录' : s}
                        icon={I.History}
                        sub={dshort(today) + ' · 示例工作区'}
                      />
                    ))}
                  {filter === '充值与保号' && !history.some((s) => /充值|保号/.test(s)) && (
                    <Empty>登记后将在这里显示</Empty>
                  )}
                </div>
              </>
            )}
          </>
        )
      case '薄弱点':
        return (
          <>
            <div className="callout">
              <I.ShieldCheck />
              <h2>核对备用方式</h2>
              <p>只比较已记录的来源和设备，共用设备的两个号码可能一起失效。</p>
            </div>
            {caps.map((k) => {
              const subset = active.filter((e) => e.kind === k),
                targets = [...new Set(subset.map((e) => e.to))]
              return targets.length ? (
                <div key={k}>
                  <Section title={k + '路径'} />
                  <div className="panel">
                    {targets.map((t) => {
                      const inbound = subset.filter((e) => e.to === t),
                        sources = inbound.map((e) => e.from),
                        devices = sources.map((s) => item(s).extra?.设备).filter(Boolean)
                      const shared = devices.length > new Set(devices).size
                      return (
                        <Line
                          key={t}
                          title={showName(t)}
                          sub={sources.map(showName).join('、')}
                          end={tag(
                            shared
                              ? '共用设备'
                              : inbound.filter((e) => e.mode === '任一可用').length > 1
                                ? '有备用组'
                                : sources.length === 1
                                  ? '仅记录一条'
                                  : '独立性待核实',
                            shared || sources.length === 1 ? 'amber' : 'blue',
                          )}
                          act={() => go('关系图', t)}
                        />
                      )
                    })}
                  </div>
                </div>
              ) : null
            })}
          </>
        )
      case '数据源':
        return (
          <>
            <div className="callout">
              <I.FileUp size={28} />
              <h2>从账单发现关联</h2>
              <p>体验识别和核对流程。原型使用内置样例，不会读取真实账单。</p>
            </div>
            <Section title="选择示例来源" />
            <div className="panel">
              {['微信支付', '支付宝', '银行 CSV'].map((n, i) => (
                <Line
                  key={n}
                  title={n}
                  icon={[I.MessageCircle, I.WalletCards, I.Landmark][i]}
                  tone={['green', 'blue', 'purple'][i]}
                  act={() =>
                    show('预览导入', 'import', n, { owner: 'hs', peer: 'video', wallet: 'direct' })
                  }
                />
              ))}
            </div>
            {btn('查看待核对建议', () => go('待核对'))}
          </>
        )
      case '待核对':
        return (
          <>
            <p>示例账单中发现这些可能的关联。确认后才会用于变更分析。</p>
            {reviews.map((e, j) => (
              <div key={j} className="reason panel">
                <b>
                  {showName(e.from)} → {showName(e.to)}
                </b>
                <p>
                  {e.kind} · {e.purpose} · 尚未确认
                </p>
                <div className="actions">
                  {[false, true].map((accept) => (
                    <button
                      className={'cta ' + (accept ? '' : 'second')}
                      key={String(accept)}
                      onClick={() => {
                        if (
                          accept &&
                          !edges.some(
                            (x) => x.from === e.from && x.to === e.to && x.kind === e.kind,
                          )
                        )
                          setEdges([...edges, e])
                        setReviews(reviews.filter((r) => r !== e))
                        record(accept ? '已确认关联，必要性待核对' : '已忽略这条建议')
                      }}
                    >
                      {accept ? '确认关联' : '忽略'}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {!reviews.length && <Empty>已全部核对</Empty>}
            {btn('导入示例账单', () => go('数据源'), true)}
          </>
        )
      case '提醒设置':
        return (
          <>
            <div className="panel">
              <Line
                title="日程提醒"
                sub="每天 09:00 合并提醒"
                icon={I.Bell}
                end={<Switch label="日程提醒" value={alerts} act={() => setAlerts(!alerts)} />}
              />
            </div>
            {alerts && (
              <>
                <Section title="提醒时间" />
                <Chips
                  values={['到期当天', '提前 1 天', '提前 3 天', '提前 7 天']}
                  value={lead}
                  on={setLead}
                />
                <Section title="锁屏预览" />
                <div className="panel">
                  <Line title="个人维护提醒" icon={I.Orbit} sub="你有待核对的日程，请解锁查看。" />
                </div>
              </>
            )}
            <p>仅预览通知效果，不会请求系统权限或发送通知。</p>
            {btn('查看日程', () => go('日程'))}
          </>
        )
      case '回收站':
        return (
          <>
            <p>恢复资产时，相应的关联会重新显示。</p>
            <div className="panel">
              {items
                .filter((i) => i.trash)
                .map((i) => (
                  <Line
                    key={i.id}
                    title={showName(i.id)}
                    sub={i.type}
                    end={
                      <button className="text" onClick={() => restore(i)}>
                        恢复
                      </button>
                    }
                  />
                ))}
              {trashCosts.map((c) => (
                <Line
                  key={c.id}
                  title={c.name}
                  sub="订阅"
                  end={
                    <button
                      className="text"
                      onClick={() => {
                        setCosts([...costs, c])
                        setTrashCosts(trashCosts.filter((i) => i.id !== c.id))
                        record('已恢复订阅')
                      }}
                    >
                      恢复
                    </button>
                  }
                />
              ))}
              {!items.some((i) => i.trash) && !trashCosts.length && <Empty>回收站为空</Empty>}
            </div>
          </>
        )
      default:
        return null
    }
  }

  function sheetContent() {
    if (!sheet) return null
    const { kind, id: k = '' } = sheet,
      obj = item(k),
      ev = events.find((e) => e.id === k)
    if (kind === 'mask')
      return (
        <>
          <p>为避免选错对象，请先显示示例信息。</p>
          {btn('显示信息', switchMask)}
        </>
      )
    const save = (label: string, action: () => void) =>
      btn(label, () => {
        if (
          Object.entries(form).some(
            ([key, s]) =>
              !['peer', 'owner', 'card'].includes(key) &&
              /(?:\d[ -]?){11,}|密码|验证码|LPA:|ICCID/i.test(s),
          )
        )
          return setError('请使用虚构的昵称和四位尾号')
        setError('')
        action()
      })
    if (kind === 'plus')
      return (
        <>
          <div className="grid">
            {types.map((t, i) => (
              <button key={t} onClick={() => addAsset(t)}>
                <Glyph icon={icons[t]} tone={pickColor(i)} />
                {t}
              </button>
            ))}
          </div>
          <div className="panel">
            <Line
              title="批量盘点账户或服务"
              icon={I.ListChecks}
              tone="green"
              act={() => show('批量盘点', 'bulk', undefined, { type: '账户' })}
            />
            <Line title="添加订阅" icon={I.ReceiptText} act={() => addSub()} />
            <Line title="记录绑定" icon={I.Link2} act={() => go('选择来源')} />
            <Line title="添加日程" icon={I.CalendarPlus} act={() => addDate()} />
            <Line title="导入示例账单" icon={I.FileUp} act={() => go('数据源')} />
          </div>
        </>
      )
    if (kind === 'bulk') {
      const candidates = [...new Set(catalog.presets.应用)]
        .filter((n) => n.toLowerCase().includes((form.search || '').toLowerCase()))
        .slice(0, 18)
      return (
        <>
          <Chips
            values={['账户', '服务']}
            value={form.type}
            on={(type) => {
              setForm({ type })
              setBatch([])
            }}
          />
          <p>逐项勾选并核对昵称。这里只建立对象，稍后可以单独确认关系。</p>
          {field('search', '搜索预设', undefined, '名称')}
          <div className="choices">
            {candidates.map((n) => (
              <button
                key={n}
                className={batch.includes(n) ? 'on' : ''}
                onClick={() => {
                  setBatch(toggle(batch, n))
                  setForm({ ...form, [n]: form[n] || n })
                }}
              >
                {n}
              </button>
            ))}
          </div>
          {batch.map((n) => field(n, n))}
          {save('确认添加 ' + batch.length + ' 项', () => {
            const labels = batch.map((n) => form[n]?.trim())
            if (
              !labels.length ||
              labels.some((n) => !n || alive.some((i) => i.name === n && i.type === form.type)) ||
              new Set(labels).size !== labels.length
            )
              return setError('请选择对象，并给同名对象设置不同昵称')
            setItems([
              ...items,
              ...labels.map((name) => ({
                id: uid(),
                name,
                type: form.type,
                region: regions[0],
                sub: '手工记录',
              })),
            ])
            go(form.type)
            record('已添加 ' + batch.length + ' 项，未建立关系')
          })}
        </>
      )
    }
    if (kind === 'add' || kind === 'edit') {
      const type = kind === 'add' ? k : obj.type,
        phone = type === '手机号',
        card = type === '银行卡'
      const presets = (
        card ? catalog.presets.银行 : phone ? catalog.presets.运营商 : catalog.presets.应用
      ).filter((s) => s.toLowerCase().includes((form.name || '').toLowerCase()))
      const editKeys = phone
        ? ['用途', '套餐', '月租', '余额', '激活截止', '下次保号']
        : card
          ? ['昵称', '还款日', '账单日', '有效期', '账单别名']
          : type === '服务'
            ? ['账单别名']
            : []
      return (
        <>
          <p>仅填写示例资料。不要输入完整号码、卡号或凭据。</p>
          {field(
            'name',
            phone ? '运营商' : card ? '银行' : '名称',
            undefined,
            '输入名称或选择预设',
          )}
          {type !== '设备' && type !== '邮箱' && (
            <Chips values={presets} value={form.name} on={(v) => setForm({ ...form, name: v })} />
          )}
          {field('region', '所属地区', selectList(regions))}
          {kind === 'add' &&
            (phone || card ? field('tail', '尾号', undefined, '4 位数字') : field('note', '用途'))}
          {kind === 'add' &&
            card &&
            field('cardKind', '卡片类型', selectList(['信用卡', '储蓄卡']))}
          {phone && (
            <>
              {field('卡类型', '卡类型', selectList(['实体 SIM', 'eSIM']))}
              {field(
                '设备',
                '所在设备',
                selectList(alive.filter((i) => i.type === '设备').map((i) => i.name)),
              )}
              {field('槽位', '槽位', selectList(['SIM 1', 'SIM 2', 'eSIM 1', 'eSIM 2', 'eSIM 3']))}
              {field('到期归档', '激活期过后', selectList(['保留', '自动归档']))}
            </>
          )}
          {editKeys.map((n) =>
            field(n, n, undefined, n === '激活截止' || n === '下次保号' ? 'YYYY-MM-DD' : '选填'),
          )}
          {save('保存' + type, () => {
            if (
              !form.name?.trim() ||
              !form.region ||
              (kind === 'add' && (phone || card) && !/^\d{4}$/.test(form.tail))
            )
              return setError('请填写名称、地区和有效的四位尾号（如适用）')
            if (phone && ['激活截止', '下次保号'].some((s) => form[s] && !validDate(form[s])))
              return setError('日期格式应为 YYYY-MM-DD')
            if (
              phone &&
              form.设备 &&
              form.槽位 &&
              alive.some(
                (o) => o.id !== k && o.extra?.设备 === form.设备 && o.extra?.槽位 === form.槽位,
              )
            )
              return setError('该设备槽位已占用')
            if (form.到期归档 === '自动归档' && !form.激活截止)
              return setError('请先填写激活截止日')
            const extra = Object.fromEntries(
              [...editKeys, '设备', '槽位', '卡类型', '到期归档']
                .filter((s) => form[s])
                .map((s) => [s, form[s]]),
            )
            const archived = extra.到期归档 === '自动归档' && extra.激活截止 < today
            const next: Item = {
              id: obj?.id || uid(),
              type,
              name: form.name.trim(),
              region: form.region,
              sub:
                obj?.sub ||
                (phone
                  ? '•••• ' + form.tail
                  : card
                    ? (form.cardKind || '信用卡') + ' · ' + form.tail
                    : form.note || type),
              extra,
              skin: obj?.skin ?? (phone ? 1 : 0),
              trash: archived,
            }
            setItems(obj ? items.map((i) => (i.id === k ? next : i)) : [next, ...items])
            if (phone) {
              const ds = dates.filter(
                (d) =>
                  d.owner !== next.id ||
                  !['号码保号', 'eSIM 激活截止', 'SIM 激活截止'].includes(d.title),
              )
              if (extra.下次保号)
                ds.push({ id: uid(), title: '号码保号', owner: next.id, date: extra.下次保号 })
              if (extra.激活截止)
                ds.push({
                  id: uid(),
                  title: (extra.卡类型 === 'eSIM' ? 'eSIM' : 'SIM') + ' 激活截止',
                  owner: next.id,
                  date: extra.激活截止,
                })
              setDates(ds)
            }
            if (archived) go('回收站')
            else if (!obj) detail(next.id)
            record(archived ? '已过激活期限，资料已归档' : '已保存' + next.name)
          })}
        </>
      )
    }
    if (kind === 'charge' || kind === 'keep')
      return (
        <>
          <p>
            {showName(k)} · {sub(obj)}
          </p>
          {kind === 'charge'
            ? field('amount', '充值金额', undefined, '仅登记，不会发起支付')
            : field('date', '下次保号日', undefined, 'YYYY-MM-DD')}
          {save('确认登记', () => {
            if (kind === 'charge') {
              if (!/^\d{1,6}(\.\d{1,2})?$/.test(form.amount) || +form.amount <= 0)
                return setError('请输入有效金额')
              record('充值登记 · ' + obj.name + ' · ' + form.amount + '（原币）')
            } else {
              if (!validDate(form.date) || form.date <= today) return setError('请选择未来的日期')
              setDates([
                ...dates.filter((d) => d.owner !== k || d.title !== '号码保号'),
                { id: uid(), title: '号码保号', date: form.date, owner: k },
              ])
              setItems(
                items.map((i) =>
                  i.id === k ? { ...i, extra: { ...i.extra, 下次保号: form.date } } : i,
                ),
              )
              record('已完成保号 · ' + obj.name)
            }
          })}
          <p>充值仅记录一次维护，余额请在核对后手动编辑。</p>
        </>
      )
    if (kind === 'cost')
      return (
        <>
          {field('name', '订阅名称')}
          {field('card', '扣款卡', options('银行卡'))}
          {field('price', '每期金额')}
          {field('currency', '币种', selectList(catalog.options.currency))}
          {field('cycle', '周期', selectList(catalog.options.cycle))}
          {field('start', '首次扣费日')}
          {field('trial', '试用结束', undefined, 'YYYY-MM-DD，选填')}
          {field('end', '订阅截止', undefined, 'YYYY-MM-DD，选填')}
          {save('保存订阅', () => {
            if (
              !form.name?.trim() ||
              !form.card ||
              !form.currency ||
              !form.cycle ||
              !/^\d{1,7}(\.\d{1,2})?$/.test(form.price) ||
              !validDate(form.start) ||
              (form.trial && (!validDate(form.trial) || form.trial > form.start)) ||
              (form.end && (!validDate(form.end) || form.end < form.start))
            )
              return setError('请核对名称、金额和扣费日期')
            const next = { ...form, id: k || uid() } as Cost
            setCosts(k ? costs.map((c) => (c.id === k ? next : c)) : [...costs, next])
            record('已保存订阅 · ' + form.name)
          })}
          {k &&
            btn(
              '移至回收站',
              () => {
                setTrashCosts([...trashCosts, costs.find((c) => c.id === k)!])
                setCosts(costs.filter((c) => c.id !== k))
                record('订阅已移至回收站')
              },
              true,
            )}
          <p>订阅只用于费用预测。付款关系需要单独确认。</p>
        </>
      )
    if (kind === 'date')
      return (
        <>
          {field('owner', '所属对象', options())}
          {field(
            'title',
            '提醒内容',
            selectList([
              '号码保号',
              '信用卡还款',
              '年费核对',
              '账单核对',
              '订阅续费',
              'eSIM 激活截止',
            ]),
          )}
          {field('date', '到期日')}
          {save('保存日程', () => {
            if (!validDate(form.date) || form.date < today || !form.owner || !form.title)
              return setError('请核对日期、提醒内容和对象')
            setDates([
              ...dates,
              { id: uid(), owner: form.owner, date: form.date, title: form.title },
            ])
            record('已添加日程')
          })}
        </>
      )
    if (kind === 'event' && ev)
      return (
        <>
          <div className="callout">
            <span>{ev.date}</span>
            <h2>{ev.title}</h2>
            <p>
              {showName(ev.owner)} · {sub(item(ev.owner))}
            </p>
          </div>
          {btn('查看所属资产', () => detail(ev.owner), true)}
          {ev.title === '号码保号'
            ? btn('登记保号', () => show('完成保号', 'keep', ev.owner, { date: '2027-02-01' }))
            : btn('标记已核对', () => {
                setDone([...done, k])
                record('已核对 · ' + ev.title)
              })}
        </>
      )
    if (kind === 'link') {
      const eligible = alive.filter(
        (i) =>
          i.id !== k &&
          !active.some((e) => e.from === k && e.to === i.id && e.kind === form.kind) &&
          (form.kind !== '支付' || ['账户', '服务'].includes(i.type)),
      )
      return (
        <>
          <p>来源 · {showName(k)}。逐项勾选已确认的关系。</p>
          <Chips
            values={
              obj.type === '银行卡'
                ? ['支付']
                : obj.type === '手机号'
                  ? ['验证', '找回', '通知']
                  : caps
            }
            value={form.kind}
            on={(v) => {
              setForm({ kind: v, purpose: v === '支付' ? '直接扣款' : v })
              setBatch([])
            }}
          />
          {field(
            'purpose',
            '用途',
            selectList(
              form.kind === '支付'
                ? ['直接扣款', '自动续费', '钱包资金来源']
                : [...new Set([form.kind, ...kinds])],
            ),
          )}
          {btn(
            '确认建立 ' + batch.length + ' 条关系',
            () => {
              setEdges([
                ...edges,
                ...batch.map((t) => edge(k, t, form.kind, '待核对', form.purpose)),
              ])
              record('已记录 ' + batch.length + ' 条关系，必要性待核对')
            },
            false,
            batch.length === 0 || !form.purpose,
          )}
          {eligible.map((o) => (
            <Line
              key={o.id}
              title={showName(o.id)}
              sub={sub(o)}
              end={<Mark yes={batch.includes(o.id)} />}
              act={() => setBatch(toggle(batch, o.id))}
            />
          ))}
        </>
      )
    }
    if (kind === 'edge') {
      const e = edges[Number(k)]
      if (!e) return null
      return (
        <>
          <h3>
            {showName(e.from)} → {showName(e.to)}
          </h3>
          <p>
            {e.purpose} · {e.kind} · {e.mode}
          </p>
          {btn('查看另一端', () => go('关系图', e.from === id ? e.to : e.from), true)}
          {e.mode !== '任一可用' &&
            btn(e.mode === '必需' ? '将必要性改为待核对' : '已核实此来源必需', () => {
              setEdges(
                edges.map((x) =>
                  x === e ? { ...x, mode: e.mode === '必需' ? '待核对' : '必需' } : x,
                ),
              )
              record('已更新关系的必要性')
            })}
          {btn(
            '解除示例关联',
            () => {
              setEdges(
                edges
                  .filter((x) => x !== e)
                  .map((x) =>
                    e.mode === '任一可用' &&
                    x.to === e.to &&
                    x.kind === e.kind &&
                    x.mode === '任一可用'
                      ? { ...x, mode: '待核对' }
                      : x,
                  ),
              )
              record('已解除示例关联')
            },
            true,
          )}
        </>
      )
    }
    if (kind === 'remove')
      return (
        <>
          <p>移除{showName(k)}后会隐藏相关关系，可以在「我 → 回收站」恢复。不会影响外部服务。</p>
          {btn('确认移除', () => {
            setItems(items.map((i) => (i.id === k ? { ...i, trash: true } : i)))
            setStack([{ title: '基础设施' }])
            record('已移至回收站')
          })}
        </>
      )
    if (kind === 'import')
      return (
        <>
          <p>{k} · 合成账单 · 3 次相似付款</p>
          <div className="panel">
            <Line icon={I.ScanLine} title="视频会员" sub="商户名待核实 · 汇 •••• 3701" />
          </div>
          {field('owner', '对应卡片', options('银行卡'))}
          {field('peer', '对应服务', options('服务'))}
          {field('wallet', '付款路径', [['direct', '直接扣款'], ...options('账户')])}
          <p>本次只生成建议。相同示例再次导入会去重。</p>
          {btn(
            '生成待核对建议',
            () => {
              const proposed =
                form.wallet === 'direct'
                  ? [edge(form.owner, form.peer, '支付', '待核对', '订阅扣款')]
                  : [
                      edge(form.owner, form.wallet, '支付', '待核对', '钱包资金来源'),
                      edge(form.wallet, form.peer, '支付', '待核对', '自动续费'),
                    ]
              const fresh = proposed.filter(
                (e) =>
                  ![...reviews, ...edges].some(
                    (old) => old.from === e.from && old.to === e.to && old.kind === e.kind,
                  ),
              )
              if (!imported.includes(k)) {
                setReviews([...reviews, ...fresh])
                setImported([...imported, k])
              }
              go('待核对')
              record(
                imported.includes(k) || !fresh.length ? '已跳过重复示例' : '已导入示例，等待确认',
              )
            },
            false,
            !form.owner || !form.peer || !form.wallet,
          )}
        </>
      )
    if (kind === 'backup')
      return (
        <>
          <div className="callout">
            <I.ShieldCheck size={28} />
            <h2>本机数据备份</h2>
            <p>
              这里只演示备份与恢复。快照暂存在本页内存中，刷新即清空，不会创建真实的 .depmap 文件。
            </p>
          </div>
          <Line
            title="当前工作区"
            icon={I.Boxes}
            sub={alive.length + ' 项资产 · ' + active.length + ' 条关系'}
          />
          {backup && (
            <Line
              icon={I.History}
              tone="green"
              title="可恢复的示例快照"
              sub={
                backup.items.filter((o) => !o.trash).length +
                ' 项资产 · ' +
                backup.plans.length +
                ' 个计划'
              }
            />
          )}
          {btn(backup ? '更新示例快照' : '创建示例快照', () => {
            setBackup(structuredClone(snapshot))
            record('已创建示例快照')
          })}
          {btn('预览恢复', () => show('预览恢复', 'restore'), true, !backup)}
        </>
      )
    if (kind === 'restore' && backup)
      return (
        <>
          <p>
            将用快照中的 {backup.items.filter((o) => !o.trash).length} 项资产、{backup.costs.length}{' '}
            项订阅和 {backup.plans.length} 个变更计划覆盖当前预览，快照之后的操作会丢失。
          </p>
          {btn('确认恢复示例', () => {
            setItems(backup.items)
            setCosts(backup.costs)
            setPlans(backup.plans)
            setEdges(backup.edges)
            setDates(backup.dates)
            setReviews(backup.reviews)
            setDone(backup.done)
            setImported(backup.imported)
            setTrashCosts(backup.trashCosts)
            setHistory(['已从快照恢复', ...backup.history])
            setStack([{ title: '我' }])
            setSheet(null)
            say('示例已恢复')
          })}
        </>
      )
    if (kind === 'ics')
      return (
        <>
          <p>会下载含虚构日期的 .ics 文件，每天合并成一条匿名事件。不含对象名称和金额。</p>
          {btn('下载示例日历', exportDays)}
        </>
      )
    if (kind === 'reset')
      return (
        <>
          <p>清空本次体验的操作，恢复初始示例。</p>
          {btn('重置原型', () => window.location.reload())}
        </>
      )
  }
  const isHome = page === '现在',
    root = tabs.includes(page),
    header = page === '资产详情' ? me?.type + '详情' : page === '地区资产' ? id : page
  return (
    <div
      className={'pdig ' + (isHome ? 'first' : '')}
      style={
        {
          '--safe': device.geometry.safeArea.top + 'px',
          '--foot': (device.platform === 'ios' ? 28 : 5) + 'px',
        } as CSSProperties
      }
    >
      {locked ? (
        <div className="locked">
          <I.Fingerprint size={65} />
          <h2>预览已锁定</h2>
          <p>本次为模拟解锁，不会读取生物信息。</p>
          {btn('解锁预览', () => setLocked(false))}
        </div>
      ) : (
        <>
          <header>
            {!root && (
              <button aria-label="返回" onClick={back}>
                <I.ChevronLeft size={25} />
              </button>
            )}
            <h1>{header}</h1>
            {isHome && <span className="date">12月15日 周二</span>}
            <div className="grow" />
            {root && (
              <button aria-label={mask ? '显示信息' : '遮蔽信息'} onClick={switchMask}>
                {mask ? <I.EyeOff /> : <I.Eye />}
              </button>
            )}
            {page !== '搜索' && (
              <button aria-label="搜索" onClick={() => go('搜索')}>
                <I.Search />
              </button>
            )}
            <button className="add" aria-label="快速添加" onClick={() => show('快速添加', 'plus')}>
              <I.Plus size={21} />
            </button>
          </header>
          <MobileScroll key={page + id + stack.length} className="scrollZone">
            <main className="pd-content">
              {isHome ? (
                home
              ) : (
                <div className="pad">
                  {mask && page !== '我' && page !== '提醒设置' ? (
                    <div className="locked">
                      <I.EyeOff size={40} />
                      <h2>内容已遮蔽</h2>
                      <p>显示信息后可查看和编辑具体对象。</p>
                      {btn('显示信息', switchMask)}
                    </div>
                  ) : (
                    screen()
                  )}
                </div>
              )}
            </main>
          </MobileScroll>
          {!keyboard.visible && (
            <nav>
              {tabs.map((t, j) => {
                const Icon = nav[j]
                return (
                  <button
                    key={t}
                    className={t === tab ? 'active' : ''}
                    onClick={() => {
                      if (t !== page) go(t)
                    }}
                  >
                    <Icon size={23} strokeWidth={t === tab ? 2.25 : 1.85} />
                    {t}
                  </button>
                )
              })}
            </nav>
          )}
          {toast && (
            <div className="notice" style={{ bottom: bottomInset + 70 }}>
              {toast}
            </div>
          )}
          <BottomSheet
            open={!!sheet}
            title={sheet?.title || '详情'}
            onOpenChange={(v) => {
              if (!v) setSheet(null)
            }}
            snap={0.82}
            description="PDIG · 示例工作区"
          >
            <div className="pd-form">
              {sheetContent()}
              {error && <p className="error">{error}</p>}
              <button
                className="cancel"
                onClick={() => {
                  keyboard.hide()
                  setSheet(null)
                }}
              >
                关闭
              </button>
            </div>
          </BottomSheet>
        </>
      )}
    </div>
  )
}
function SortList({ list, update }: { list: Item[]; update: (next: Item[]) => void }) {
  const [held, hold] = useState(-1)
  const [hover, over] = useState(-1)
  function move(i: number, j: number) {
    if (i >= 0 && j >= 0 && j < list.length && i !== j) {
      const order = [...list]
      order.splice(j, 0, ...order.splice(i, 1))
      update(order)
    }
    hold(-1)
    over(-1)
  }
  return (
    <>
      <p>拖动右侧手柄调整顺序，或用上下箭头微调。</p>
      <div className="panel">
        {list.map((i, n) => (
          <div className={'sortRow ' + (hover === n ? 'dragOver' : '')} data-row={n} key={i.id}>
            <span className="grow">
              <b>{i.name}</b>
              <small>{i.sub}</small>
            </span>
            <button aria-label={'上移' + i.name} disabled={n === 0} onClick={() => move(n, n - 1)}>
              <I.ArrowUp size={16} />
            </button>
            <button
              aria-label={'下移' + i.name}
              disabled={n === list.length - 1}
              onClick={() => move(n, n + 1)}
            >
              <I.ArrowDown size={16} />
            </button>
            <button
              data-scroll-drag="ignore"
              className="grip"
              aria-label={'拖动' + i.name}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                hold(n)
                over(n)
              }}
              onPointerMove={(e) => {
                if (held < 0) return
                const row = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-row]')
                if (row) over(Number(row.getAttribute('data-row')))
              }}
              onPointerUp={() => move(held, hover)}
              onPointerCancel={() => move(-1, -1)}
            >
              <I.GripVertical size={19} />
            </button>
          </div>
        ))}
      </div>
    </>
  )
}
function Mark({ yes }: { yes: boolean }) {
  return yes ? (
    <I.CircleCheck color="#2266ff" fill="#e5efff" size={22} />
  ) : (
    <I.Circle color="#c0cbdb" size={22} />
  )
}
function Studio({ item, mask, save }: { item: Item; mask: boolean; save: (v: number) => void }) {
  const [skin, set] = useState(item.skin || 0)
  return (
    <>
      <CardArt item={{ ...item, skin }} mask={mask} />
      <Section title="选择外观" />
      <div className="skins">
        {tones.map((s, j) => (
          <button key={s} className={skin === j ? 'chosen' : ''} onClick={() => set(j)}>
            <CardArt item={{ ...item, skin: j }} mask={true} mini />
            <span>{s}</span>
          </button>
        ))}
      </div>
      <button className="cta" onClick={() => save(skin)}>
        保存外观
      </button>
    </>
  )
}
