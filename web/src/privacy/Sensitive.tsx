/**
 * Privacy Mask —— 诚实的能力边界（§24–§26）。
 *
 * Web 没有 Android FLAG_SECURE 等价能力，所以这里只叫「隐私遮蔽」：
 * - 敏感值不进入可见文本
 * - 敏感值也不进入 aria-label / title / data-*
 * - 遮蔽是渲染层的“不呈现”，不是加密；真正的保护来自锁定与加密 vault
 */
import type { ReactNode } from 'react'
import { useRuntime } from '../app/store.tsx'

export const MASK_TEXT = '••••••'

export function useMasked(): boolean {
  return useRuntime().prefs.privacyMask
}

export function Sensitive({
  value,
  className,
}: {
  value: string | null | undefined
  className?: string
}): ReactNode {
  const masked = useMasked()
  if (value === null || value === undefined || value === '')
    return <span className={className}>未记录</span>
  if (masked) {
    return (
      <span className={`sensitive masked ${className ?? ''}`} aria-label="敏感信息已遮蔽">
        {MASK_TEXT}
      </span>
    )
  }
  return <span className={`sensitive ${className ?? ''}`}>{value}</span>
}

/** 复合标签（例如「银行卡 · 0000」）整段遮蔽，避免 last4 泄漏。 */
export function SensitiveLabel({
  parts,
  className,
}: {
  parts: Array<string | null | undefined>
  className?: string
}): ReactNode {
  const masked = useMasked()
  const text = parts.filter((part): part is string => Boolean(part && part !== '')).join(' · ')
  if (text === '') return <span className={className}>未记录</span>
  if (masked) {
    return (
      <span className={`sensitive masked ${className ?? ''}`} aria-label="敏感信息已遮蔽">
        {MASK_TEXT}
      </span>
    )
  }
  return <span className={`sensitive ${className ?? ''}`}>{text}</span>
}

/** 结构化字段的值展示：隐私遮蔽开启时返回遮蔽文本（不返回原值）。 */
export function maskedOrValue(value: string, masked: boolean): string {
  return masked ? MASK_TEXT : value
}

/**
 * 长文本（finding 解释 / 记录标题 / 计划动作说明）的隐私投影。
 *
 * 遮蔽时**不渲染原文字符串**（不是 CSS blur）：DOM 里根本不出现明文，
 * 因此屏幕阅读器、选择复制、DevTools 与打印都拿不到敏感内容。
 * 未记录与已遮蔽是两种不同状态，不能互相替代。
 */
export function SensitiveText({
  value,
  className,
  placeholder = MASK_TEXT,
}: {
  value: string | null | undefined
  className?: string
  placeholder?: string
}): ReactNode {
  const masked = useMasked()
  if (value === null || value === undefined || value === '') {
    return <span className={className}>未记录</span>
  }
  if (masked) {
    return (
      <span className={`sensitive masked ${className ?? ''}`} aria-label="敏感信息已遮蔽">
        {placeholder}
      </span>
    )
  }
  return <span className={className}>{value}</span>
}

/**
 * 遮蔽状态下的治理动作门槛：
 * 需要阅读真实证据才能做出的决定（接受提案 / 解决 drift / 确认关系）在遮蔽时必须禁用，
 * 并说明原因，而不是让用户在看不到依据的情况下签字。
 */
export function maskedGovernanceReason(masked: boolean): string | null {
  return masked ? '隐私遮蔽开启时无法完整阅读依据；请先解除遮蔽再做出确认。' : null
}

/**
 * 遮蔽状态下的治理门控（Goal 要求：遮蔽时禁用需要读证据的操作）。
 *
 * 说明的是「为什么不能点」，而不是静默禁用：
 * - 按钮 `disabled` + `title` 说明原因；
 * - 页面另有 `<p role="note">` 可见说明（见 MaskedGovernanceNote）。
 */
export function useMaskedGovernance(): { masked: boolean; reason: string | null } {
  const masked = useMasked()
  return { masked, reason: maskedGovernanceReason(masked) }
}

export function MaskedGovernanceNote({ reason }: { reason: string | null }): ReactNode {
  if (!reason) return null
  return (
    <p className="form-note masked-gate" role="note" data-testid="masked-governance-note">
      {reason}
    </p>
  )
}
