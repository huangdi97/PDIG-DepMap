import { describe, expect, it } from 'vitest'
import type { Capability, Dependency } from '../../src/domain/types.ts'
import { computeSingleSourceKeys } from '../../src/domain/infrastructure-findings.ts'

/** §4.1.1 governed kernel —— computeSingleSourceKeys 的 4 条永久性质。 */

const T0 = '2026-09-13T00:00:00.000Z'

function dep(
  id: string,
  from: string,
  to: string,
  capability: Capability = 'payment',
  state: 'active' | 'retired' = 'active',
  criticality: 'required' | 'unknown' = 'required',
  groupId: string | null = null,
): Dependency {
  return {
    id,
    from,
    relation: 'funding_source',
    to,
    capability,
    criticality,
    groupId,
    state,
    origin: 'manual',
    confirmedAt: T0,
    lastVerifiedAt: T0,
    retiredAt: state === 'retired' ? T0 : null,
    evidenceRefs: [],
    verificationBasis: { type: 'user_confirmed', verifiedAt: T0 },
    createdAt: T0,
    updatedAt: T0,
  }
}

describe('computeSingleSourceKeys (§4.1.1 SOF kernel)', () => {
  it('P1 retired 边不是活跃路径：1 活跃 + 1 retired → SOF，且 retired 自身不产生 key', () => {
    const keys = computeSingleSourceKeys([
      dep('d1', 'card-a', 'svc', 'payment', 'active'),
      dep('d2', 'card-b', 'svc', 'payment', 'retired'),
    ])
    expect(keys).toEqual([{ nodeId: 'svc', capability: 'payment', sourceEdgeId: 'd1' }])
  })

  it('P1b 全 retired → 无 key', () => {
    const keys = computeSingleSourceKeys([
      dep('d1', 'card-a', 'svc', 'payment', 'retired'),
      dep('d2', 'card-b', 'svc', 'payment', 'retired'),
    ])
    expect(keys).toEqual([])
  })

  it('P2 DependencyGroup 不豁免：组内 2 活跃成员 → 无 SOF；1 活跃成员（另 1 retired）→ SOF', () => {
    const group2Active = computeSingleSourceKeys([
      dep('d1', 'card-a', 'svc', 'payment', 'active', 'required', 'g1'),
      dep('d2', 'card-b', 'svc', 'payment', 'active', 'required', 'g1'),
    ])
    expect(group2Active).toEqual([])

    const group1Active = computeSingleSourceKeys([
      dep('d1', 'card-a', 'svc', 'payment', 'active', 'required', 'g1'),
      dep('d2', 'card-b', 'svc', 'payment', 'retired', 'required', 'g1'),
    ])
    expect(group1Active).toEqual([{ nodeId: 'svc', capability: 'payment', sourceEdgeId: 'd1' }])
  })

  it('P3 criticality 不属于 §4.1：unknown 单路径同样产生 key', () => {
    const keys = computeSingleSourceKeys([
      dep('d1', 'card-a', 'svc', 'payment', 'active', 'unknown'),
    ])
    expect(keys).toEqual([{ nodeId: 'svc', capability: 'payment', sourceEdgeId: 'd1' }])
  })

  it('P4 capability 逐 (to, capability) 独立计数：payment 与 recovery 各自判定', () => {
    const keys = computeSingleSourceKeys([
      dep('d1', 'card-a', 'svc', 'payment'),
      dep('d2', 'phone-a', 'svc', 'recovery'),
      dep('d3', 'phone-b', 'svc', 'recovery'),
    ])
    expect(keys).toEqual([{ nodeId: 'svc', capability: 'payment', sourceEdgeId: 'd1' }])
  })

  it('输出确定性：按 nodeId → capability → sourceEdgeId 排序', () => {
    const keys = computeSingleSourceKeys([
      dep('d1', 'a', 'zeta', 'payment'),
      dep('d2', 'b', 'alpha', 'recovery'),
      dep('d3', 'c', 'alpha', 'payment'),
    ])
    expect(keys.map((k) => `${k.nodeId}/${k.capability}`)).toEqual([
      'alpha/payment',
      'alpha/recovery',
      'zeta/payment',
    ])
  })
})
