import { describe, expect, test } from 'vitest'
import { agendaOf, dueWithin, groupByNode, seedState } from '../../src/lab/model.ts'

const TODAY = '2026-12-15'

describe('lab v2 提醒窗口（纯函数）', () => {
  test('dueWithin 按提前量收口：当天 / 提前 N 天', () => {
    const state = seedState(TODAY)
    const agenda = agendaOf(state, TODAY)
    const sameDay = dueWithin(agenda, '当天', TODAY)
    expect(sameDay.every((item) => item.date === TODAY)).toBe(true)
    const week = dueWithin(agenda, '提前 7 天', TODAY)
    expect(week.every((item) => item.date <= '2026-12-22')).toBe(true)
    expect(week.length).toBeGreaterThanOrEqual(sameDay.length)
  })

  test('dueWithin 不含窗口外与过去项', () => {
    const items = [
      { id: 'a', title: 't', owner: 'o', date: '2026-12-14' },
      { id: 'b', title: 't', owner: 'o', date: '2026-12-15' },
      { id: 'c', title: 't', owner: 'o', date: '2026-12-23' },
    ]
    expect(dueWithin(items, '提前 7 天', TODAY).map((item) => item.id)).toEqual(['b'])
  })
})

describe('lab v2 对象关联（纯函数）', () => {
  const nodes = [
    { id: 'n1', name: '测试银行卡' },
    { id: 'n2', name: '另一张卡' },
  ]

  test('按关联对象分组：已关联 / 未关联 / 对象不可用', () => {
    const costs = [
      {
        id: 'c1',
        name: 'A',
        card: '',
        nodeId: 'n1',
        price: '10',
        currency: 'CNY',
        cycle: '每月' as const,
        start: '2026-01-01',
      },
      {
        id: 'c2',
        name: 'B',
        card: '',
        nodeId: 'n1',
        price: '20',
        currency: 'CNY',
        cycle: '每月' as const,
        start: '2026-01-01',
      },
      {
        id: 'c3',
        name: 'C',
        card: '散卡',
        price: '30',
        currency: 'CNY',
        cycle: '每月' as const,
        start: '2026-01-01',
      },
      {
        id: 'c4',
        name: 'D',
        card: '',
        nodeId: 'gone',
        price: '40',
        currency: 'CNY',
        cycle: '每月' as const,
        start: '2026-01-01',
      },
    ]
    const groups = groupByNode(costs, nodes)
    const linked = groups.find((group) => group.nodeId === 'n1')
    expect(linked?.label).toBe('测试银行卡')
    expect(linked?.costs.map((cost) => cost.id)).toEqual(['c1', 'c2'])
    const unlinked = groups.find((group) => group.nodeId === null)
    expect(unlinked?.label).toBe('未关联对象')
    expect(unlinked?.costs.map((cost) => cost.id).sort()).toEqual(['c3', 'c4'])
  })

  test('回收站里的订阅不进入分组', () => {
    const costs = [
      {
        id: 'c1',
        name: 'A',
        card: '',
        nodeId: 'n1',
        price: '10',
        currency: 'CNY',
        cycle: '每月' as const,
        start: '2026-01-01',
        trash: true,
      },
    ]
    expect(groupByNode(costs, nodes)).toEqual([])
  })

  test('续费日程携带关联对象', () => {
    const state = seedState(TODAY)
    state.costs = [
      {
        id: 'c1',
        name: 'A',
        card: '卡',
        nodeId: 'n1',
        price: '10',
        currency: 'CNY',
        cycle: '每月',
        start: TODAY,
      },
    ]
    const agenda = agendaOf(state, TODAY)
    const renewal = agenda.find((item) => item.title === 'A续费')
    expect(renewal?.nodeId).toBe('n1')
    expect(renewal?.kindHint).toBe('续费推算')
  })
})
