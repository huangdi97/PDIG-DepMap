import { expect, test } from '@playwright/test'
import { createVault, openNav, openNode } from './helpers.ts'

/** E2E-L11 编辑资料：改名/改发卡机构 → 详情与列表同步。 */
test.describe.configure({ mode: 'serial' })

test('E2E-L11 编辑资料', async ({ page }) => {
  await createVault(page)
  await openNav(page, '基础设施')
  await page.getByRole('button', { name: '添加对象' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('类型', { exact: true }).selectOption('payment_instrument')
  await dialog.getByLabel('名称', { exact: true }).fill('拼错名字的卡')
  await dialog.getByLabel('发卡机构（可选）').fill('错误银行')
  await dialog.getByLabel('卡号后四位（可选）').fill('9999')
  await dialog.getByRole('button', { name: '确认添加' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await openNode(page, '拼错名字的卡')
  await page.getByRole('button', { name: '编辑资料' }).click()
  const edit = page.getByRole('dialog')
  await edit.getByLabel('名称').fill('更正名字的卡')
  await edit.getByLabel('发卡机构（可选）').fill('更正银行')
  await edit.getByLabel('卡号后四位（可选）').fill('8888')
  await edit.getByRole('button', { name: '保存' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  const detail = await page.getByTestId('node-detail').innerText()
  await expect(detail).toContain('更正名字的卡')
  await expect(detail).toContain('•••• •••• •••• 8888')

  // 列表同步
  await openNav(page, '基础设施')
  await expect(page.getByTestId('infrastructure-view')).toContainText('更正名字的卡')
})
