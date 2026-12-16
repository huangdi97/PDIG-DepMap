import { expect, test } from '@playwright/test'
import { addNode, createVault, openNav, openNode } from './helpers.ts'

/** 旅程五（临时探针）：地区冲突 → 对象是否被静默丢弃。 */
test('E2E-L10 地区冲突', async ({ page }) => {
  const step = async (label: string, fn: () => Promise<string>) => {
    try {
      const detail = await fn()
      console.log(`STEP OK | ${label} | ${detail}`)
    } catch (error) {
      console.log(`STEP FAIL | ${label} | ${(error as Error).message.slice(0, 200)}`)
      throw error
    }
  }

  const confirmRegion = async (name: string, territory: string): Promise<void> => {
    await openNode(page, name)
    await page.getByRole('button', { name: '确认地区' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('地区侧面（facet）').selectOption('issuance_jurisdiction')
    await dialog.getByLabel('地区（ISO 3166）').selectOption(territory)
    await dialog.getByRole('button', { name: '确认为已核实' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }

  await createVault(page)
  await step('建两卡并确认不同地区（同 facet）', async () => {
    await addNode(page, { kind: 'payment_instrument', name: '内地卡', last4: '1101' })
    await addNode(page, { kind: 'payment_instrument', name: '香港卡', last4: '2202' })
    await confirmRegion('内地卡', 'CN')
    await confirmRegion('香港卡', 'HK')
    return 'both confirmed'
  })

  await step('两个地区胶囊同时亮起（多地区分布，非冲突）', async () => {
    await openNav(page, '现在')
    await expect(page.getByTestId('earth-anchor-CN')).toBeVisible({ timeout: 30_000 })
    await expect(page.getByTestId('earth-anchor-HK')).toBeVisible({ timeout: 30_000 })
    // 各地区视角都能看到自己的对象
    await page.getByTestId('earth-anchor-CN').click()
    await expect(page.getByTestId('now-view')).toContainText('内地卡')
    await page.keyboard.press('Escape')
    await page.getByTestId('earth-anchor-HK').click()
    await expect(page.getByTestId('now-view')).toContainText('香港卡')
    return 'both region pills work with real data'
  })
})
