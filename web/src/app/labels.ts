/**
 * 消费端展示词表（presentation only）。
 *
 * 这不是 Canonical 枚举：真值仍在 spec/ 与 core/。这里只负责把 kind 显示成人话，
 * 因此 UI 不需要（也不允许）从 Core 里 import 枚举。
 */
export const KIND_ORDER = [
  'identity_anchor',
  'payment_instrument',
  'account',
  'service',
  'membership',
  'device',
  'custom',
] as const

export const KIND_LABEL: Record<string, string> = {
  identity_anchor: '身份锚点',
  payment_instrument: '支付工具',
  account: '账户',
  service: '服务',
  membership: '会员',
  device: '设备',
  custom: '自定义',
}

export function kindLabel(kind: string): string {
  return KIND_LABEL[kind] ?? kind
}

/** 按展示顺序分组（空组不返回）。 */
export function groupByKind<T extends { kind: string }>(
  items: readonly T[],
): Array<{ kind: string; label: string; items: T[] }> {
  const buckets = new Map<string, T[]>()
  for (const item of items) {
    const bucket = buckets.get(item.kind) ?? []
    bucket.push(item)
    buckets.set(item.kind, bucket)
  }
  const rank = (kind: string): number => {
    const index = KIND_ORDER.indexOf(kind as (typeof KIND_ORDER)[number])
    return index === -1 ? KIND_ORDER.length : index
  }
  return [...buckets.entries()]
    .sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]))
    .map(([kind, grouped]) => ({ kind, label: kindLabel(kind), items: grouped }))
}
