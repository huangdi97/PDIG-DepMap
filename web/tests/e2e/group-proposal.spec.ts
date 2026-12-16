import { expect, test } from '@playwright/test'
import { addNode, addRelation, createVault, openNode } from './helpers.ts'

/** E2E-L12 组合提案：机器侦测 → 用户确认/拒绝（Proposal ≠ Reality 生命周期）。 */
test.describe.configure({ mode: 'serial' })

test('E2E-L12 组合提案', async ({ page }) => {
  await createVault(page)

  // P1. 两条资金来源 → 机器提议 ANY 组合候选（单条边不提议）
  await addNode(page, { kind: 'payment_instrument', name: '主卡', last4: '0001' })
  await addNode(page, { kind: 'payment_instrument', name: '备用卡', last4: '0002' })
  await addNode(page, { kind: 'account', name: '订阅账户' })
  await openNode(page, '订阅账户')
  await addRelation(page, {
    relation: 'funding_source',
    direction: 'incoming',
    peer: '主卡',
    criticality: 'required',
  })
  await expect(page.getByTestId('node-detail')).toContainText('主卡')
  await expect(page.getByTestId('group-proposals')).toHaveCount(0)
  await addRelation(page, {
    relation: 'funding_source',
    direction: 'incoming',
    peer: '备用卡',
    criticality: 'required',
  })
  const proposal = page.getByTestId('group-proposal')
  await expect(proposal).toContainText('主卡')
  await expect(proposal).toContainText('备用卡')
  await expect(proposal).toContainText('ANY')

  // P2. 对象详情接受 → 成为 Reality（DependencyGroup），候选消失
  await proposal.getByRole('button', { name: '确认为备用组合（ANY）' }).click()
  await expect(page.getByTestId('group-proposal')).toHaveCount(0)
  await expect(page.getByTestId('node-detail')).toContainText('已确认组合')

  // P3. 组确认后 SOF 不再对该目标触发
  await page.goto('/#/findings')
  await expect(page.getByTestId('findings-view')).toBeVisible()
  await expect(page.getByTestId('findings-view')).not.toContainText('SINGLE_POINT_OF_FAILURE')

  // P4. 第二对：候选同时出现在导入页提案面 → 在那里拒绝
  await addNode(page, { kind: 'payment_instrument', name: '卡C', last4: '0003' })
  await addNode(page, { kind: 'payment_instrument', name: '卡D', last4: '0004' })
  await addNode(page, { kind: 'account', name: '备用账户' })
  await openNode(page, '备用账户')
  await addRelation(page, {
    relation: 'funding_source',
    direction: 'incoming',
    peer: '卡C',
    criticality: 'required',
  })
  await addRelation(page, {
    relation: 'funding_source',
    direction: 'incoming',
    peer: '卡D',
    criticality: 'required',
  })
  await expect(page.getByTestId('group-proposal')).toContainText('卡C')

  await page.goto('/#/import')
  const importRow = page.getByTestId('group-proposal')
  await expect(importRow).toContainText('备用账户')
  await importRow.getByRole('button', { name: '拒绝', exact: true }).click()
  await expect(page.getByTestId('group-proposal')).toHaveCount(0)

  // P5. 拒绝是持久决定：切走再切回不重现（§11：有显著新证据才会重提）
  await openNode(page, '备用账户')
  await expect(page.getByTestId('group-proposals')).toHaveCount(0)
})
