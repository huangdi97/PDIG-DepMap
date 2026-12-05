import { expect, test } from '@playwright/test'
import { PASSWORD, addNode, createVault, openNav, openNode, unlock } from './helpers.ts'
import type { Page } from '@playwright/test'

/**
 * E2E-32..34 —— 维护编辑器 / occurrence 投影 / 展示偏好持久化。
 *
 * 纪律：
 * - 编辑器只走既有 command 通道（fencing/epoch 与其它写命令一致）。
 * - 到期日只来自 Core 记录的 `next_due_at`；没有记录时必须显示「到期日未记录（不推算）」，
 *   绝不根据 cadence + 上次完成时间编造日期。
 * - 展示偏好写在 vault 内文档（meta.presentation_profile_v1），不写 localStorage 明文。
 */
async function reloadAndUnlock(page: Page): Promise<void> {
  await page.reload()
  await expect(page.getByLabel('本地密码')).toBeVisible({ timeout: 60_000 })
  await unlock(page)
}

test('E2E-32 维护资料：受控字段写入 + 完成记录（demo）', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/?demo=1#/infrastructure')
  await expect(page.getByTestId('infrastructure-view')).toBeVisible({ timeout: 60_000 })
  await openNode(page, '示例银行卡')

  const panel = page.getByTestId('maintenance-panel')
  await expect(panel).toBeVisible()
  // 已记录的受控事实（账单日 / 年费币种）
  await expect(page.getByTestId('maintenance-facts')).toContainText('账单日')
  await expect(page.getByTestId('maintenance-facts')).toContainText('12')

  // occurrence：年费检查有 Core 记录的到期日 → scheduled
  const occurrences = page.getByTestId('maintenance-occurrence')
  await expect(occurrences.first()).toBeVisible()
  const cardStatuses = await occurrences.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute('data-status')),
  )
  expect(cardStatuses).toContain('scheduled')

  // 编辑器写入受控字段（走 command 通道）
  await page.getByLabel('维护字段', { exact: true }).selectOption('card_payment_due_day')
  await page.getByLabel('值类型', { exact: true }).selectOption('integer')
  await page.getByLabel('值', { exact: true }).fill('20')
  await page.getByRole('button', { name: '保存事实' }).click()
  await expect(page.getByTestId('maintenance-facts')).toContainText('还款日')
  await expect(page.getByTestId('maintenance-facts')).toContainText('20')

  // 保号维护的 schedule 没有 next_due_at → no_date（不根据 cadence 推算）
  await openNode(page, '示例主号码')
  await expect(page.getByTestId('maintenance-panel')).toBeVisible()
  const phoneStatuses = await occurrences.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute('data-status')),
  )
  expect(phoneStatuses).toContain('no_date')
  await expect(page.getByTestId('maintenance-panel')).toContainText('到期日未记录（不推算）')

  // 记录一次完成：只写「今天」，不发明下一次到期日
  const keepAlive = page
    .locator('[data-testid="maintenance-occurrence"][data-status="no_date"]')
    .first()
  await keepAlive.getByRole('button', { name: '记录一次完成（今天）' }).click()
  await expect(keepAlive).toContainText('上次完成：20')
  await expect(keepAlive).toContainText('到期日未记录（不推算）')
})

test('E2E-33 维护资料与展示偏好在真实 vault 中持久化（reload 后仍在）', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await createVault(page)
  await openNav(page, '基础设施')
  await addNode(page, {
    kind: 'payment_instrument',
    name: '维护测试卡',
    issuer: '测试银行',
    last4: '9876',
  })
  await openNode(page, '维护测试卡')

  const panel = page.getByTestId('maintenance-panel')
  await expect(panel).toBeVisible()
  await expect(page.getByTestId('maintenance-empty')).toContainText('未记录 ≠ 已免费')
  await expect(page.getByTestId('maintenance-occurrences-empty')).toContainText(
    '没有记录不代表不需要维护',
  )

  await page.getByLabel('维护字段', { exact: true }).selectOption('card_billing_day')
  await page.getByLabel('值类型', { exact: true }).selectOption('integer')
  await page.getByLabel('值', { exact: true }).fill('15')
  await page.getByRole('button', { name: '保存事实' }).click()
  await expect(page.getByTestId('maintenance-facts')).toContainText('15')

  // 展示偏好：暂停自转 → 写入 vault 内文档
  await openNav(page, '现在')
  await expect(page.getByTestId('now-view')).toBeVisible()
  await page.getByRole('button', { name: '暂停自转' }).click()
  await expect(page.getByRole('button', { name: '继续自转' })).toBeVisible()
  // 不写 localStorage 明文
  const keys = await page.evaluate(() => Object.keys(window.localStorage))
  expect(keys.filter((key) => key.toLowerCase().includes('presentation'))).toEqual([])

  await reloadAndUnlock(page)
  await openNav(page, '现在')
  // 解锁后偏好从 vault 文档恢复：地球保持暂停
  await expect(page.getByRole('button', { name: '继续自转' })).toBeVisible({ timeout: 30_000 })

  await openNav(page, '基础设施')
  await openNode(page, '维护测试卡')
  await expect(page.getByTestId('maintenance-facts')).toContainText('账单日')
  await expect(page.getByTestId('maintenance-facts')).toContainText('15')
})

test('E2E-34 维护编辑拒绝 Canonical 之外的值（写后 decoder 复验）', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await createVault(page)
  await openNav(page, '基础设施')
  await addNode(page, {
    kind: 'payment_instrument',
    name: '维护校验卡',
    issuer: '测试银行',
    last4: '1111',
  })
  await openNode(page, '维护校验卡')

  // decimal_string 只接受数字字符串：填 'abc' 必须被拒绝，且不落盘
  await page.getByLabel('维护字段', { exact: true }).selectOption('card_annual_fee_amount')
  await page.getByLabel('值类型', { exact: true }).selectOption('decimal_string')
  await page.getByLabel('值', { exact: true }).fill('abc')
  await page.getByRole('button', { name: '保存事实' }).click()

  await expect(page.getByTestId('maintenance-empty')).toBeVisible()
  await expect(page.getByTestId('maintenance-facts')).toHaveCount(0)
  // 用户看到明确的失败提示（role=alert），而不是静默成功
  await expect(page.getByRole('alert').filter({ hasText: '维护事实无效' }).first()).toBeVisible({
    timeout: 15_000,
  })
})
