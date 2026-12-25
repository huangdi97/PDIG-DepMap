import { decodeIdentityAnchorProfile } from './canonical-profiles.ts'

/**
 * 身份标识比较键（spec identity-anchor-subtype-v1 §23，frozen 2026-12-25）。
 *
 * 比较键只存在于「比较时」，永不落盘、永不改写用户确认的原始值（§14/§23 性质 2）。
 * 保守规则（宁可漏报，不可误报）：
 * - phone_number：只去掉排版分隔符（空白、-、(、)、.）；不推断国家码 / 拨号上下文 /
 *   运营商；去掉分隔符后为空 → null。
 * - email_address：按最后一个 @ 拆分；local part 原样保留（区分大小写，不重写）；
 *   域名转小写；local 或域为空 → null。
 * - other_identity 或缺失已确认 identifier → null。
 */
export function identityComparisonKey(subtype: string, raw: string): string | null {
  const trimmed = raw.trim()
  if (trimmed === '') return null
  if (subtype === 'phone_number') {
    const compact = trimmed.replace(/[\s\-().]/g, '')
    return compact === '' ? null : compact
  }
  if (subtype === 'email_address') {
    const at = trimmed.lastIndexOf('@')
    if (at <= 0 || at === trimmed.length - 1) return null
    const local = trimmed.slice(0, at)
    const domain = trimmed.slice(at + 1).toLowerCase()
    return `${local}@${domain}`
  }
  return null
}

export interface IdentityDuplicateNode {
  readonly id: string
  readonly name: string
  readonly kind: string
  readonly archived: boolean
  readonly fields: Readonly<Record<string, unknown>>
}

export interface IdentityDuplicateCandidate {
  readonly id: string
  readonly name: string
}

/**
 * 找出与给定身份锚点「可能重复」的其他活跃身份锚点（§23）。
 *
 * 纯投影：不写任何数据、不合并、不退役、不 bump graphRevision；
 * 只比较受治理的已确认 identifier（裸 fields.subtype 不作数）；
 * 同 subtype + 同比较键才算候选；已归档锚点不是候选；按 name、id 确定性排序。
 */
export function findIdentityDuplicates(
  anchor: IdentityDuplicateNode,
  candidates: readonly IdentityDuplicateNode[],
): IdentityDuplicateCandidate[] {
  if (anchor.archived || anchor.kind !== 'identity_anchor') return []
  const decoded = decodeIdentityAnchorProfile(anchor.kind, anchor.fields)
  if (!decoded.confirmed || decoded.profile.identifier === null) return []
  const key = identityComparisonKey(decoded.profile.subtype, decoded.profile.identifier.value)
  if (key === null) return []
  const duplicates: IdentityDuplicateCandidate[] = []
  for (const node of candidates) {
    if (node.id === anchor.id || node.archived || node.kind !== 'identity_anchor') continue
    const other = decodeIdentityAnchorProfile(node.kind, node.fields)
    if (!other.confirmed || other.profile.identifier === null) continue
    if (other.profile.subtype !== decoded.profile.subtype) continue
    const otherKey = identityComparisonKey(other.profile.subtype, other.profile.identifier.value)
    if (otherKey === key) duplicates.push({ id: node.id, name: node.name })
  }
  duplicates.sort((a, b) => {
    if (a.name !== b.name) return a.name < b.name ? -1 : 1
    if (a.id === b.id) return 0
    return a.id < b.id ? -1 : 1
  })
  return duplicates
}
