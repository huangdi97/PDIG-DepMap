/**
 * Web 实验室（号卡实验室的 Web 试用面）—— 纯示例数据模型。
 *
 * 边界（对齐 spec/ui-vnext/INVENTORY_LAB.md 的隔离原则）：
 * - 只服务「订阅与费用 / 日程 / 提醒 / 回收站 / 卡面外观」等实验室能力的展示；
 * - 数据只存在本机浏览器 localStorage（pdig.web.lab.v1），**不写入加密 vault**；
 * - 不参与 Impact 判定、不产生提案、不生成任何「必须处理」结论；
 * - 每个入口都明示「实验室 · 示例数据」，请勿输入真实敏感信息。
 */
export type LabCycle = '每周' | '每月' | '每季' | '每半年' | '每年'

export interface LabCost {
  id: string
  name: string
  /** 展示用扣款对象标签（示例数据；与 vault 对象的关联将随实验室后续接入）。 */
  card: string
  price: string
  currency: string
  cycle: LabCycle
  start: string
  trial?: string
  end?: string
  trash?: boolean
}

export interface LabEvent {
  id: string
  title: string
  /** 展示用归属标签（示例数据）。 */
  owner: string
  date: string
}

export interface LabRecord {
  id: string
  kind: 'charge' | 'keep'
  label: string
  detail: string
  at: string
}

export interface LabState {
  version: 1
  enabled: boolean
  costs: LabCost[]
  dates: LabEvent[]
  records: LabRecord[]
  skins: Record<string, number>
  done: string[]
}

/** 本地日期（YYYY-MM-DD），按浏览器本地时区。 */
export function localToday(): string {
  const now = new Date()
  const month = `${now.getMonth() + 1}`.padStart(2, '0')
  const day = `${now.getDate()}`.padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

export function addDays(date: string, days: number): string {
  const base = new Date(`${date}T00:00:00`)
  base.setDate(base.getDate() + days)
  const month = `${base.getMonth() + 1}`.padStart(2, '0')
  const day = `${base.getDate()}`.padStart(2, '0')
  return `${base.getFullYear()}-${month}-${day}`
}

export function uid(): string {
  return Math.random().toString(36).slice(2)
}

export function validDate(value: string): boolean {
  if (!/^20\d\d-\d\d-\d\d$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

/** 首次启用实验室时的示例数据（日期相对今天，保证日历始终有内容）。 */
export function seedState(today: string): LabState {
  return {
    version: 1,
    enabled: false,
    costs: [
      {
        id: 'lab-cost-1',
        name: '网易云音乐',
        card: '招行示例卡',
        price: '18',
        currency: 'CNY',
        cycle: '每月',
        start: addDays(today, -150),
      },
      {
        id: 'lab-cost-2',
        name: '腾讯视频',
        card: '招行示例卡',
        price: '30',
        currency: 'CNY',
        cycle: '每月',
        start: addDays(today, -6),
        trial: addDays(today, -7),
      },
      {
        id: 'lab-cost-3',
        name: 'iCloud+',
        card: '汇丰示例卡',
        price: '23',
        currency: 'HKD',
        cycle: '每月',
        start: addDays(today, -200),
      },
      {
        id: 'lab-cost-4',
        name: 'Netflix',
        card: '三井示例卡',
        price: '1590',
        currency: 'JPY',
        cycle: '每月',
        start: addDays(today, -50),
      },
      {
        id: 'lab-cost-5',
        name: '百度网盘',
        card: '工行示例卡',
        price: '198',
        currency: 'CNY',
        cycle: '每年',
        start: addDays(today, -330),
      },
    ],
    dates: [
      { id: 'lab-date-1', title: '号码保号', owner: '移动示例号', date: addDays(today, 1) },
      { id: 'lab-date-2', title: '信用卡还款', owner: '招行示例卡', date: addDays(today, 3) },
      {
        id: 'lab-date-3',
        title: 'eSIM 激活截止',
        owner: 'SoftBank 示例号',
        date: addDays(today, 14),
      },
      { id: 'lab-date-4', title: '年费核对', owner: '招行示例卡', date: addDays(today, 35) },
    ],
    records: [],
    skins: {},
    done: [],
  }
}

const CYCLE_STEP: Record<LabCycle, number> = {
  每周: 0,
  每月: 1,
  每季: 3,
  每半年: 6,
  每年: 12,
}

/** 某订阅在指定自然月内的预计扣费日（月底取当月末；首次扣费日之前/截止之后不算）。 */
export function schedule(cost: LabCost, month: string): string[] {
  const monthParts = month.split('-')
  const year = Number(monthParts[0])
  const monthIndex = Number(monthParts[1])
  const startParts = cost.start.split('-')
  const startYear = Number(startParts[0])
  const startMonth = Number(startParts[1])
  const startDay = Number(startParts[2])
  const daysInMonth = new Date(Date.UTC(year, monthIndex, 0)).getUTCDate()
  const monthDiff = 12 * (year - startYear) + (monthIndex - startMonth)
  const result: string[] = []
  for (let day = 1; day <= daysInMonth; day++) {
    const date = `${month}-${`${day}`.padStart(2, '0')}`
    if (date < cost.start) continue
    if (cost.end !== undefined && date > cost.end) continue
    if (cost.cycle === '每周') {
      if ((Date.parse(date) - Date.parse(cost.start)) % 604_800_000 === 0) result.push(date)
      continue
    }
    if (monthDiff % CYCLE_STEP[cost.cycle] === 0 && day === Math.min(daysInMonth, startDay)) {
      result.push(date)
    }
  }
  return result
}

/** 指定自然月内全部扣费（按日期升序）。 */
export function costsByMonth(costs: LabCost[], month: string): Array<LabCost & { date: string }> {
  return costs
    .filter((cost) => !cost.trash)
    .flatMap((cost) => schedule(cost, month).map((date) => ({ ...cost, date })))
    .sort((a, b) => a.date.localeCompare(b.date))
}

/** 月份偏移 → YYYY-MM（基于本地今天）。 */
export function monthAt(offset: number, today: string): string {
  const todayParts = today.split('-')
  const year = Number(todayParts[0])
  const month = Number(todayParts[1])
  const target = new Date(Date.UTC(year, month - 1 + offset, 1))
  return `${target.getUTCFullYear()}-${`${target.getUTCMonth() + 1}`.padStart(2, '0')}`
}

/** 聚合某月费用：按币种求和（分为单位，不折算）。 */
export function sumByCurrency(
  costs: Array<{ currency: string; price: string }>,
): Array<[string, string]> {
  return Object.entries(
    costs.reduce<Record<string, number>>((acc, cost) => {
      acc[cost.currency] = (acc[cost.currency] ?? 0) + Math.round(Number(cost.price) * 100)
      return acc
    }, {}),
  ).map(([currency, cents]) => [currency, (cents / 100).toFixed(2)])
}

export interface LabAgendaItem {
  id: string
  title: string
  owner: string
  date: string
}

/** 日程 = 手工登记的日期 + 订阅续费推算 + 试用到期，全部是实验室示例。 */
export function agendaOf(state: LabState, today: string): LabAgendaItem[] {
  const items: LabAgendaItem[] = [...state.dates]
  for (let offset = 0; offset <= 12; offset++) {
    const month = monthAt(offset, today)
    for (const entry of costsByMonth(state.costs, month)) {
      items.push({
        id: `${entry.id}-${entry.date}`,
        title: `${entry.name}续费`,
        owner: entry.card,
        date: entry.date,
      })
    }
  }
  for (const cost of state.costs) {
    if (cost.trial !== undefined && !cost.trash) {
      items.push({
        id: `${cost.id}-trial`,
        title: `${cost.name}试用到期`,
        owner: cost.card,
        date: cost.trial,
      })
    }
  }
  const seen = new Set<string>()
  return items
    .filter((item) => {
      if (item.date < today || seen.has(item.id)) return false
      if (state.done.includes(item.id)) return false
      seen.add(item.id)
      return true
    })
    .sort((a, b) => a.date.localeCompare(b.date))
}

/** 匿名日历导出：按天去重，只有日期与通用标题，无对象名、无金额。 */
export function buildAnonymousIcs(
  events: LabAgendaItem[],
  now: Date,
): { days: string[]; ics: string } {
  const stamp = now.toISOString().replaceAll('-', '').replaceAll(':', '').slice(0, 15) + 'Z'
  const days = [...new Set(events.map((event) => event.date))].sort()
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PDIG//Lab//ZH',
    ...days.flatMap((day) => [
      'BEGIN:VEVENT',
      `UID:lab-${day}@pdig.invalid`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day.replaceAll('-', '')}`,
      'SUMMARY:示例维护提醒',
      'CLASS:PRIVATE',
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
    '',
  ]
  return { days, ics: lines.join('\r\n') }
}

/** 原型同款卡面色调（presentation only，不写 vault）。 */
export const LAB_SKIN_TONES = ['朱砂', '深海', '紫藤', '松石', '星球'] as const

export const LAB_SKIN_FILTERS = [
  'none',
  'hue-rotate(225deg)',
  'hue-rotate(288deg)',
  'hue-rotate(177deg)',
  'brightness(0.82) saturate(1.15)',
] as const

export function skinFilter(skin: number | undefined): string {
  const normalized = ((((skin ?? 0) % LAB_SKIN_FILTERS.length) + LAB_SKIN_FILTERS.length) %
    LAB_SKIN_FILTERS.length) as number
  return LAB_SKIN_FILTERS[normalized] ?? 'none'
}
