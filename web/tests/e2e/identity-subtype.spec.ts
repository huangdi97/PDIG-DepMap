import { expect, test } from '@playwright/test'
import { addNode, createVault, openNav, openNode } from './helpers.ts'

/**
 * E2E-L16 身份类型重确认（spec identity-anchor-subtype-v1 §21）：
 * 分类修正的治理写路径 —— 误选 other_identity 的锚点可修正为 phone_number，
 * 语义后果（更换手机号模板解锁）随之而来；机器永不推断，只执行用户显式选择。
 */
test.describe.configure({ mode: 'serial' })

test('E2E-L16 身份类型重确认', async ({ page }) => {
  await createVault(page)
  await openNav(page, '基础设施')
  await addNode(page, { kind: 'identity_anchor', name: '误分类的号码', subtype: 'other' })
  await openNode(page, '误分类的号码')

  // 修正前：其他身份；更换手机号模板不可建
  await expect(page.getByTestId('node-detail')).toContainText('其他身份')
  await expect(page.getByTestId('node-detail')).not.toContainText('更换手机号')

  // 修正 → phone_number（用户显式选择，词表来自 Core 投影）
  await page
    .getByTestId('identity-edit-entry')
    .getByRole('button', { name: '修正身份类型' })
    .click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('身份类型', { exact: true }).selectOption({ label: '手机号' })
  await dialog.getByRole('button', { name: '保存' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // 修正后：详情如实显示 + 语义后果（更换手机号模板出现）
  await expect(page.getByTestId('node-detail')).toContainText('手机号')
  await expect(page.getByTestId('node-detail')).toContainText('更换手机号')

  // 持久：切走再切回仍是修正后的值
  await openNode(page, '误分类的号码')
  await expect(page.getByTestId('node-detail')).toContainText('手机号')
})
