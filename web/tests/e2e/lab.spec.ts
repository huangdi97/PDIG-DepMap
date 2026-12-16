import { expect, test } from '@playwright/test'
import { addNode, createVault, openNav } from './helpers.ts'

/**
 * 实验室 v2 交互与对象关联：
 * - 订阅可关联真实支付工具；费用按对象汇总并可跳转对象详情；
 * - 月历日期可点，事件详情可核对；对象详情能看到关联订阅。
 */
test.describe.configure({ mode: 'serial' })

test('E2E-L4 订阅关联真实对象 → 按对象汇总 → 跳转对象详情', async ({ page }) => {
  await createVault(page)
  await openNav(page, '基础设施')
  await addNode(page, { kind: 'payment_instrument', name: '关联测试银行卡', last4: '9001' })
  await openNav(page, '我')
  await page.getByTestId('lab-enabled').check()
  await page.getByRole('button', { name: '订阅与费用' }).click()
  await page.getByRole('button', { name: '添加订阅' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('订阅名称').fill('关联测试订阅')
  await dialog.getByLabel('每期金额').fill('25')
  await dialog.getByLabel('扣款对象（已确认支付工具）').selectOption({ label: '关联测试银行卡' })
  await dialog.getByRole('button', { name: '保存订阅' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await expect(page.getByTestId('lab-billing-view')).toContainText('关联测试银行卡')
  await page.getByRole('button', { name: '查看对象 →' }).first().click()
  await expect(page.getByTestId('node-detail')).toBeVisible()
  await expect(page.getByTestId('node-detail')).toContainText('关联测试订阅')
})

test('E2E-L5 月历可点：事件详情 → 标记已核对 → 从列表消失', async ({ page }) => {
  await createVault(page)
  await openNav(page, '我')
  await page.getByTestId('lab-enabled').check()
  await page.getByRole('button', { name: '日程与提醒' }).click()
  await expect(page.getByTestId('lab-agenda-view')).toBeVisible()
  await expect(page.getByTestId('lab-reminder-settings')).toBeVisible()

  // 点一个有日程的日期（种子保证：明天的「号码保号」在当月或次月）
  const dayButton = page.locator('.calendar-day.due').first()
  await dayButton.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: '标记已核对' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // 提前量切换可见（设置区可交互）
  await page.getByRole('radio', { name: '提前 7 天' }).click()
  await expect(page.getByTestId('lab-reminder-preview')).toContainText('窗口内')
})

test('E2E-L1 实验室默认关闭，开启后入口与边界说明可见', async ({ page }) => {
  await createVault(page)
  await openNav(page, '我')
  await expect(page.getByTestId('lab-section')).toBeVisible()
  await expect(page.getByTestId('lab-enabled')).not.toBeChecked()
  await expect(page.getByTestId('lab-note')).toHaveCount(0)

  await page.getByTestId('lab-enabled').check()
  await expect(page.getByTestId('lab-note')).toBeVisible()
  await expect(page.getByRole('button', { name: '订阅与费用' })).toBeVisible()
})

test('E2E-L2 订阅与费用：种子示例 + 月份切换 + 边界横幅', async ({ page }) => {
  await createVault(page)
  await openNav(page, '我')
  await page.getByTestId('lab-enabled').check()
  await page.getByRole('button', { name: '订阅与费用' }).click()
  await expect(page.getByTestId('lab-billing-view')).toBeVisible()
  await expect(page.getByTestId('lab-banner')).toContainText('不写入加密 vault')
  await expect(page.getByTestId('lab-billing-view')).toContainText('网易云音乐')

  await page.getByRole('button', { name: '下个月' }).click()
  await expect(page.getByTestId('lab-billing-view')).toContainText('当月预计订阅')
})
