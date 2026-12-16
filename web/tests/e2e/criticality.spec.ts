import { expect, test } from '@playwright/test'
import { addNode, addRelation, createVault, openNav, openNode } from './helpers.ts'

/**
 * E2E-L15 criticality 决策更新：用户修正自己对已确认关系的 asserted 强度。
 * 此前 criticality 只能在确认那一刻选择，之后无法修正 —— Now 页
 * 「关键性未知的关系」注意项没有任何天然解决路径（只能销毁重录）。
 */
test.describe.configure({ mode: 'serial' })

const unknownFact = (page: import('@playwright/test').Page) =>
  page.locator('.fact', { hasText: '关键性未知的关系' }).locator('.fact-value')

test('E2E-L15 criticality 决策更新', async ({ page }) => {
  await createVault(page)

  // U1. 默认 unknown 确认 → Now 页注意项 = 1
  await addNode(page, { kind: 'payment_instrument', name: '主卡', last4: '0001' })
  await addNode(page, { kind: 'payment_instrument', name: '备用卡', last4: '0002' })
  await addNode(page, { kind: 'account', name: '订阅账户' })
  await openNode(page, '订阅账户')
  await addRelation(page, {
    relation: 'funding_source',
    direction: 'incoming',
    peer: '主卡',
    criticality: 'unknown',
  })
  await expect(page.getByTestId('node-detail')).toContainText('criticality: unknown')
  await openNav(page, '现在')
  await expect(unknownFact(page)).toHaveText('1')

  // U2. 升级为 required（用户明确选择；Now 页注意项归零）
  await openNode(page, '订阅账户')
  await page.getByRole('button', { name: '关键性改为 required' }).click()
  await expect(page.getByTestId('node-detail')).toContainText('criticality: required')
  await openNav(page, '现在')
  await expect(unknownFact(page)).toHaveText('0')

  // U3. 降级方向同样可用（required → unknown）
  await openNode(page, '订阅账户')
  await addRelation(page, {
    relation: 'funding_source',
    direction: 'incoming',
    peer: '备用卡',
    criticality: 'required',
  })
  const row = page.locator('.rel-row', { hasText: '备用卡' }).first()
  await row.getByRole('button', { name: '关键性改为 unknown' }).click()
  await expect(row).toContainText('criticality: unknown')
  await openNav(page, '现在')
  await expect(unknownFact(page)).toHaveText('1')

  // U4. 修正随 vault 持久：切走再切回仍是各自最终值
  await openNode(page, '订阅账户')
  await expect(page.locator('.rel-row', { hasText: '主卡' }).first()).toContainText(
    'criticality: required',
  )
  await expect(page.locator('.rel-row', { hasText: '备用卡' }).first()).toContainText(
    'criticality: unknown',
  )
})
