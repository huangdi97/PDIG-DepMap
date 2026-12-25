import { describe, expect, it } from 'vitest'
import {
  findIdentityDuplicates,
  identityComparisonKey,
  type IdentityDuplicateNode,
} from '../../src/domain/identity-duplicates.ts'

/**
 * §23 身份标识重复候选（review, not merge）—— 比较键与候选查找。
 *
 * 核心纪律：宁可漏报，不可误报。比较键只在比较时存在、不改写原始值；
 * 不推断国家码/拨号上下文；email local part 原样保留。
 */

function anchor(
  id: string,
  name: string,
  subtype: string,
  value: string | null,
  options: { archived?: boolean; kind?: string } = {},
): IdentityDuplicateNode {
  const fields: Record<string, unknown> = {
    identity_anchor_profile: {
      version: 1,
      subtype,
      verification_basis_type: 'user_confirmed',
      confirmed_at: '2026-12-20T00:00:00Z',
      evidence_refs: ['test:anchor'],
      ...(value === null
        ? {}
        : {
            identifier: {
              value,
              verification_basis_type: 'user_confirmed',
              confirmed_at: '2026-12-20T00:00:00Z',
              evidence_refs: ['test:identifier'],
            },
          }),
    },
  }
  return {
    id,
    name,
    kind: options.kind ?? 'identity_anchor',
    archived: options.archived ?? false,
    fields,
  }
}

describe('identityComparisonKey (§23)', () => {
  it('phone：只去掉排版分隔符，同一号码的不同写法比较键相同', () => {
    expect(identityComparisonKey('phone_number', ' 138 0000 0000 ')).toBe('13800000000')
    expect(identityComparisonKey('phone_number', '138-0000-0000')).toBe('13800000000')
    expect(identityComparisonKey('phone_number', '(138) 0000.0000')).toBe('13800000000')
  })

  it('phone：不推断国家码 / 拨号上下文（不同写法不强行相等）', () => {
    expect(identityComparisonKey('phone_number', '+86 138 0000 0000')).toBe('+8613800000000')
    expect(identityComparisonKey('phone_number', '+86 138 0000 0000')).not.toBe(
      identityComparisonKey('phone_number', '138 0000 0000'),
    )
    expect(identityComparisonKey('phone_number', '013800000000')).not.toBe(
      identityComparisonKey('phone_number', '13800000000'),
    )
  })

  it('email：域名小写、local part 原样保留（区分大小写，不重写）', () => {
    expect(identityComparisonKey('email_address', 'Alice@Example.COM')).toBe('Alice@example.com')
    expect(identityComparisonKey('email_address', 'Alice@example.com')).toBe('Alice@example.com')
    expect(identityComparisonKey('email_address', 'alice@example.com')).not.toBe(
      identityComparisonKey('email_address', 'Alice@example.com'),
    )
  })

  it('email：按最后一个 @ 拆分；缺 @ / 空 local / 空域 → null', () => {
    expect(identityComparisonKey('email_address', 'a@b@Example.com')).toBe('a@b@example.com')
    expect(identityComparisonKey('email_address', 'no-at-sign')).toBeNull()
    expect(identityComparisonKey('email_address', '@example.com')).toBeNull()
    expect(identityComparisonKey('email_address', 'alice@')).toBeNull()
  })

  it('other_identity / 空值 / 只有分隔符 → null', () => {
    expect(identityComparisonKey('other_identity', 'anything')).toBeNull()
    expect(identityComparisonKey('phone_number', '   ')).toBeNull()
    expect(identityComparisonKey('phone_number', ' - ( ) . ')).toBeNull()
    expect(identityComparisonKey('unknown_subtype', '13800000000')).toBeNull()
  })
})

describe('findIdentityDuplicates (§23)', () => {
  it('同 subtype + 同比较键的活跃锚点是候选（排除自己），按 name、id 排序', () => {
    const a = anchor('n-a', '主号 A', 'phone_number', '138 0000 0000')
    const b = anchor('n-b', '主号 B', 'phone_number', '13800000000')
    const c = anchor('n-c', '主号 C', 'phone_number', '138-0000-0000')
    const other = anchor('n-x', '别的号码', 'phone_number', '13900000000')
    expect(findIdentityDuplicates(a, [a, b, c, other])).toEqual([
      { id: 'n-b', name: '主号 B' },
      { id: 'n-c', name: '主号 C' },
    ])
    expect(findIdentityDuplicates(b, [a, b, c, other])).toEqual([
      { id: 'n-a', name: '主号 A' },
      { id: 'n-c', name: '主号 C' },
    ])
  })

  it('已归档锚点不是候选；已归档的查询锚点也不产生候选', () => {
    const a = anchor('n-a', '主号 A', 'phone_number', '13800000000')
    const archived = anchor('n-b', '旧主号', 'phone_number', '13800000000', { archived: true })
    expect(findIdentityDuplicates(a, [a, archived])).toEqual([])
    expect(findIdentityDuplicates(archived, [a, archived])).toEqual([])
  })

  it('不同 subtype 永不比较（即使原始字符串相同）', () => {
    const phone = anchor('n-a', '号码', 'phone_number', 'same@example.com')
    const email = anchor('n-b', '邮箱', 'email_address', 'same@example.com')
    expect(findIdentityDuplicates(phone, [phone, email])).toEqual([])
    expect(findIdentityDuplicates(email, [phone, email])).toEqual([])
  })

  it('other_identity / 无已确认 identifier / 裸 fields.subtype 都不产生候选', () => {
    const other = anchor('n-a', '其他', 'other_identity', '13800000000')
    const noIdentifier = anchor('n-b', '无标识', 'phone_number', null)
    const bareSubtype = {
      id: 'n-c',
      name: '裸 subtype',
      kind: 'identity_anchor',
      archived: false,
      fields: { subtype: 'phone_number', identifier: '13800000000' },
    }
    const real = anchor('n-d', '真锚点', 'phone_number', '13800000000')
    expect(findIdentityDuplicates(other, [other, real])).toEqual([])
    expect(findIdentityDuplicates(noIdentifier, [noIdentifier, real])).toEqual([])
    expect(findIdentityDuplicates(bareSubtype, [bareSubtype, real])).toEqual([])
  })

  it('非 identity_anchor 节点不参与', () => {
    const card = anchor('n-card', '卡', 'phone_number', '13800000000', {
      kind: 'payment_instrument',
    })
    const real = anchor('n-a', '主号', 'phone_number', '13800000000')
    expect(findIdentityDuplicates(real, [real, card])).toEqual([])
  })

  it('只读投影：不修改输入、不写入任何东西（原始值原样保留）', () => {
    const a = anchor('n-a', '主号 A', 'phone_number', '138 0000 0000')
    const b = anchor('n-b', '主号 B', 'phone_number', '13800000000')
    const snapshot = JSON.stringify([a, b])
    findIdentityDuplicates(a, [a, b])
    expect(JSON.stringify([a, b])).toBe(snapshot)
  })
})
