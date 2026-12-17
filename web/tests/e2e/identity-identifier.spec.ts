import { expect, test } from '@playwright/test'
import { addNode, createVault, openNav, openNode } from './helpers.ts'

/**
 * E2E-L17 标识值补录（spec identity-anchor-subtype-v1 §22 add path）：
 * 创建时未填号码的锚点可以补录一次；已确认的标识值不可就地修改（保守路径 = 退役重建）。
 */
test.describe.configure({ mode: 'serial' })

test('E2E-L17 标识值补录', async ({ page }) => {
  await createVault(page)
  await openNav(page, '基础设施')
  // phone subtype、无 identifier（identifier 可选，留空 = 暂未记录）
  await addNode(page, { kind: 'identity_anchor', name: '未填号码的锚点', subtype: 'phone' })
  await openNode(page, '未填号码的锚点')

  // 补录前：已确认标识 = 未记录
  await expect(page.getByTestId('node-detail')).toContainText('未记录')

  // 补录（独立确认 §14；确认后不可就地修改）
  await page.getByRole('button', { name: '补录标识值' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('号码', { exact: true }).fill('13912345678')
  await dialog.getByRole('button', { name: '确认补录' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // 补录后：详情如实显示标识值（默认未开遮蔽，明文可见；遮蔽由隐私偏好负责）
  await expect(page.getByTestId('node-detail')).toContainText('13912345678')

  // 补录是一次性动作：已有标识值后按钮不再出现
  await expect(page.getByRole('button', { name: '补录标识值' })).toHaveCount(0)

  // 持久：切走再切回仍在
  await openNode(page, '未填号码的锚点')
  await expect(page.getByTestId('node-detail')).toContainText('13912345678')
  await expect(page.getByRole('button', { name: '补录标识值' })).toHaveCount(0)
})
