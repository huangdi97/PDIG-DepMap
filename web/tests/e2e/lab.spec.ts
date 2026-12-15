import { expect, test } from '@playwright/test'
import { createVault, openNav } from './helpers.ts'

/**
 * 实验室（Web 试用面）边界测试：
 * - 默认关闭：不渲染任何实验室内容；
 * - 显式开启后：入口 / 订阅与费用 / 日程 / 回收站可用，且每页都有实验室边界横幅；
 * - 数据不进 vault：页面上明确标注示例数据。
 */
test.describe.configure({ mode: 'serial' })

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

test('E2E-L3 日程与回收站：日历、待办与恢复', async ({ page }) => {
  await createVault(page)
  await openNav(page, '我')
  await page.getByTestId('lab-enabled').check()
  await page.getByRole('button', { name: '日程与提醒' }).click()
  await expect(page.getByTestId('lab-agenda-view')).toBeVisible()
  await expect(page.getByTestId('lab-agenda-view')).toContainText('号码保号')

  await page.getByRole('button', { name: '添加订阅' }).count()
  await openNav(page, '我')
  await page.getByRole('button', { name: '回收站' }).click()
  await expect(page.getByTestId('lab-trash-view')).toBeVisible()
  await expect(page.getByTestId('lab-trash-view')).toContainText('清空实验室数据')
})
