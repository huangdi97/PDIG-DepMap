import test from 'node:test'
import assert from 'node:assert/strict'
import {
  links,
  simulate,
  edge,
  routes,
  schedule,
  initialCosts,
  costsByMonth,
  validDate,
} from '../src/model.ts'

test('loss of one payment route keeps the second confirmed source', () => {
  const impact = simulate(links, ['cm'], ['支付'])
  assert.deepEqual(
    impact.map((i) => [i.id, i.status]),
    [
      ['wx', '必须处理'],
      ['music', '必须处理'],
      ['video', '需要核对'],
      ['metro', '仍有备用'],
    ],
  )
  const both = simulate(links, ['cm', 'ic'], ['支付'])
  assert.equal(both.find((i) => i.id === 'metro').status, '必须处理')
  assert.equal(simulate(links, ['cm'], ['验证']).length, 0)
})
test('unknown edges and cycles do not produce additional losses', () => {
  const graph = [
    edge('card', 'wallet'),
    edge('wallet', 'card'),
    edge('wallet', 'sub', '支付', '待核对'),
    edge('sub', 'other'),
  ]
  assert.deepEqual(
    simulate(graph, ['card'], ['支付']).map((x) => x.status),
    ['必须处理', '需要核对'],
  )
  assert.deepEqual(routes(graph, 'other', true), [['card', 'wallet', 'sub', 'other']])
  assert.deepEqual(routes(graph, 'card', false), [['card', 'wallet', 'sub', 'other']])
})
test('restoring one resource only changes the relevant capabilities', () => {
  assert.equal(
    simulate(links, ['ch', 'mail'], ['找回']).find((x) => x.id === 'ali').status,
    '必须处理',
  )
  assert.equal(simulate(links, ['mail'], ['找回']).find((x) => x.id === 'ali').status, '仍有备用')
  assert.equal(simulate(links, [], ['找回']).length, 0)
})
test('monthly projection anchors to original date with no month-end drift', () => {
  const sub = { ...initialCosts[0], start: '2028-01-31' }
  assert.deepEqual(schedule(sub, '2028-02'), ['2028-02-29'])
  assert.deepEqual(schedule(sub, '2028-03'), ['2028-03-31'])
  assert.deepEqual(schedule({ ...sub, end: '2028-02-10' }, '2028-02'), [])
  assert.deepEqual(schedule({ ...sub, cycle: '每周' }, '2028-02'), [
    '2028-02-07',
    '2028-02-14',
    '2028-02-21',
    '2028-02-28',
  ])
  assert.equal(validDate('2027-02-29'), false)
  assert.equal(
    costsByMonth(initialCosts, '2027-01')
      .filter((c) => c.currency === 'CNY')
      .reduce((n, c) => n + Number(c.price), 0),
    246,
  )
})
