import { expect, test } from '@playwright/test'
import { addNode, createVault, openNav, openNode } from './helpers.ts'

/** E2E-L8 地区事实：确认地区 → 地球胶囊出现 → 地区视角过滤。 */
test.describe.configure({ mode: 'serial' })

test('E2E-L8 确认地区 → 地球胶囊 → 地区视角', async ({ page }) => {
  await createVault(page)
  await openNav(page, '基础设施')
  await addNode(page, { kind: 'payment_instrument', name: '地区测试卡', last4: '6600' })
  await openNode(page, '地区测试卡')

  // 空态：未记录地区事实
  await expect(page.getByTestId('region-empty')).toBeVisible()

  // 确认地区（受治理写入）
  await page.getByRole('button', { name: '确认地区' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('地区侧面（facet）').selectOption('issuance_jurisdiction')
  await dialog.getByLabel('地区（ISO 3166）').selectOption('CN')
  await dialog.getByRole('button', { name: '确认为已核实' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // 详情显示已确认事实
  const regionSection = page.getByTestId('region-section')
  await expect(regionSection).toContainText('签发地区')
  await expect(regionSection).toContainText('CN')

  // 回到「现在」：地球出现 CN 胶囊（来自 Core Region Lens，不再只有 demo）
  await openNav(page, '现在')
  await expect(page.getByTestId('earth-anchor-CN')).toBeVisible({ timeout: 30_000 })

  // 地区胶囊 → 地区视角含该对象
  await page.getByTestId('earth-anchor-CN').click()
  await expect(page.getByTestId('region-banner')).toBeVisible()
  await expect(page.getByTestId('now-view')).toContainText('地区测试卡')
})
