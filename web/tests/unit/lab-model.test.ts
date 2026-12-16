import type { LabCost } from '../../src/lab/model.ts'
import { describe, expect, test } from 'vitest'
import {
  agendaOf,
  buildAnonymousIcs,
  costsByMonth,
  localToday,
  monthAt,
  schedule,
  seedState,
  sumByCurrency,
  validDate,
} from '../../src/lab/model.ts'

const TODAY = '2026-12-15'

describe('lab schedule（订阅推算是纯函数）', () => {
  test('每月：按首次扣费日的锚点推算，月底取当月末', () => {
    const cost = seedState(TODAY).costs[0]
    if (cost === undefined) throw new Error('seed missing monthly cost')
    const anchor = Number(cost.start.slice(8))
    const february = schedule(cost, '2027-02')
    if (anchor > 28) {
      expect(february).toEqual([`2027-02-28`])
    } else {
      expect(february).toEqual([`2027-02-${`${anchor}`.padStart(2, '0')}`])
    }
  })

  test('每年：只有锚点月有扣费', () => {
    const state = seedState(TODAY)
    const yearly = state.costs.find((cost) => cost.cycle === '每年')
    if (yearly === undefined) throw new Error('seed missing yearly cost')
    const anchorMonth = yearly.start.slice(5, 7)
    const year = '2027'
    const hits = schedule(yearly, `${year}-${anchorMonth}`)
    expect(hits.length).toBe(1)
    const otherMonths = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
      .filter((month) => `${month}`.padStart(2, '0') !== anchorMonth)
      .flatMap((month) => schedule(yearly, `${year}-${`${month}`.padStart(2, '0')}`))
    expect(otherMonths).toEqual([])
  })

  test('每周：按 7 天锚点对齐', () => {
    const cost: LabCost = {
      id: 'w1',
      name: '周付',
      card: '卡',
      price: '5',
      currency: 'CNY',
      cycle: '每周',
      start: '2026-12-01', // 周二
    }
    const hits = schedule(cost, '2026-12')
    // 12-01、12-08、12-15、12-22、12-29
    expect(hits).toEqual(['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22', '2026-12-29'])
  })

  test('每季：只在锚点月的季倍数月扣费', () => {
    const cost: LabCost = {
      id: 'q1',
      name: '季付',
      card: '卡',
      price: '90',
      currency: 'CNY',
      cycle: '每季',
      start: '2026-01-10',
    }
    expect(schedule(cost, '2026-01')).toEqual(['2026-01-10'])
    expect(schedule(cost, '2026-02')).toEqual([])
    expect(schedule(cost, '2026-04')).toEqual(['2026-04-10'])
    expect(schedule(cost, '2026-07')).toEqual(['2026-07-10'])
    expect(schedule(cost, '2026-10')).toEqual(['2026-10-10'])
  })

  test('每半年：锚点月与 +6 个月', () => {
    const cost: LabCost = {
      id: 's1',
      name: '半年付',
      card: '卡',
      price: '300',
      currency: 'CNY',
      cycle: '每半年',
      start: '2026-03-20',
    }
    expect(schedule(cost, '2026-03')).toEqual(['2026-03-20'])
    expect(schedule(cost, '2026-09')).toEqual(['2026-09-20'])
    expect(schedule(cost, '2026-06')).toEqual([])
    expect(schedule(cost, '2027-03')).toEqual(['2027-03-20'])
  })

  test('首次扣费日之前与订阅截止之后不推算', () => {
    const base = seedState(TODAY).costs[0]
    if (base === undefined) throw new Error('seed missing monthly cost')
    const cost: LabCost = {
      id: base.id,
      name: base.name,
      card: base.card,
      price: base.price,
      currency: base.currency,
      cycle: base.cycle,
      start: '2027-01-10',
      end: '2027-03-10',
    }
    expect(schedule(cost, '2026-12')).toEqual([])
    expect(schedule(cost, '2027-01')).toEqual(['2027-01-10'])
    expect(schedule(cost, '2027-03')).toEqual(['2027-03-10'])
    expect(schedule(cost, '2027-04')).toEqual([])
  })
})

describe('lab 月份与聚合', () => {
  test('monthAt 支持跨年偏移', () => {
    expect(monthAt(0, TODAY)).toBe('2026-12')
    expect(monthAt(1, TODAY)).toBe('2027-01')
    expect(monthAt(-12, TODAY)).toBe('2025-12')
  })

  test('sumByCurrency 按币种分合（分精度，不折算）', () => {
    const totals = sumByCurrency([
      { currency: 'CNY', price: '18' },
      { currency: 'CNY', price: '30' },
      { currency: 'HKD', price: '23.5' },
    ])
    expect(totals).toContainEqual(['CNY', '48.00'])
    expect(totals).toContainEqual(['HKD', '23.50'])
  })

  test('costsByMonth 按日期升序', () => {
    const state = seedState(TODAY)
    const month = monthAt(0, TODAY)
    const entries = costsByMonth(state.costs, month)
    const dates = entries.map((entry) => entry.date)
    expect([...dates].sort()).toEqual(dates)
  })
})

describe('lab agenda 与 ICS', () => {
  test('日程 = 手工日期 + 续费推算 + 试用到期，过去与已核对不出现', () => {
    const state = seedState(TODAY)
    const agenda = agendaOf(state, TODAY)
    expect(agenda.every((item) => item.date >= TODAY)).toBe(true)
    expect(agenda.some((item) => item.title === '号码保号')).toBe(true)
    expect(agenda.some((item) => item.title.endsWith('续费'))).toBe(true)
    const first = agenda[0]
    if (first === undefined) throw new Error('agenda should not be empty for seed')
    const doneId = first.id
    const after = agendaOf({ ...state, done: [doneId] }, TODAY)
    expect(after.some((item) => item.id === doneId)).toBe(false)
  })

  test('匿名 ICS：按天去重，只有通用标题，无对象名与金额', () => {
    const state = seedState(TODAY)
    const agenda = agendaOf(state, TODAY)
    const { days, ics } = buildAnonymousIcs(agenda, new Date('2026-12-15T00:00:00Z'))
    expect(new Set(days).size).toBe(days.length)
    expect(ics).toContain('CLASS:PRIVATE')
    const summaries = ics.split('\r\n').filter((line) => line.startsWith('SUMMARY:'))
    expect(summaries.length).toBe(days.length)
    for (const summary of summaries) {
      expect(summary).toBe('SUMMARY:示例维护提醒')
    }
    for (const cost of state.costs) {
      expect(ics).not.toContain(cost.name)
    }
    for (const date of state.dates) {
      expect(ics).not.toContain(date.owner)
    }
  })
})

describe('lab 基础校验', () => {
  test('validDate 拒绝非真实日期', () => {
    expect(validDate('2026-02-30')).toBe(false)
    expect(validDate('2026-12-15')).toBe(true)
    expect(validDate('2026-1-5')).toBe(false)
  })

  test('seed 的今天与本地时区一致（不引入固定演示日期）', () => {
    const state = seedState(localToday())
    expect(state.version).toBe(1)
    expect(state.enabled).toBe(false)
    expect(state.costs.length).toBeGreaterThan(0)
  })
})
