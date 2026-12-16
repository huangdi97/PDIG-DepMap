import { test } from '@playwright/test'
import { addNode, addRelation, createVault, openNode } from './helpers.ts'

/** 旅程四（临时探针）：备用组（DependencyGroup）确认与退役 —— 核心语义从未实测。 */
test('E2E-L9 备用组', async ({ page }) => {
  const step = async (label: string, fn: () => Promise<string>) => {
    try {
      const detail = await fn()
      console.log(`STEP OK | ${label} | ${detail}`)
    } catch (error) {
      console.log(`STEP FAIL | ${label} | ${(error as Error).message.slice(0, 200)}`)
      throw error
    }
  }

  await createVault(page)

  // G1. 两条卡 → 一个账户，确认 ANY 备用组
  await step('建两条资金来源', async () => {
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
    await addRelation(page, {
      relation: 'funding_source',
      direction: 'incoming',
      peer: '备用卡',
      criticality: 'required',
    })
    const detail = await page.getByTestId('node-detail').innerText()
    return 'two incoming edges: ' + (detail.includes('主卡') && detail.includes('备用卡'))
  })

  await step('确认 ANY 备用组', async () => {
    const boxes = page.getByTestId('node-detail').locator('.group-select input[type=checkbox]')
    await boxes.nth(0).check()
    await boxes.nth(1).check()
    await page.getByLabel('组合模式').selectOption('ANY')
    await page.getByRole('button', { name: '确认组合' }).click()
    await page.waitForTimeout(500)
    const detail = await page.getByTestId('node-detail').innerText()
    return 'group visible: ' + (detail.includes('ANY') || detail.includes('组合'))
  })

  // G2. 组对 Impact 的影响：现在页 finding（SOF 消失）？
  await step('SOF finding 消失', async () => {
    await page.goto('/#/findings')
    const findings = await page.getByTestId('findings-view').innerText()
    return 'no SOF for 订阅账户: ' + !findings.includes('SINGLE_POINT_OF_FAILURE')
  })

  // G3. 退役组内一条边 → SOF 仍被组抑制（Core 规则：组存在即抑制；成员状态在组列表可见）
  await step('退役一条组内边', async () => {
    await openNode(page, '订阅账户')
    const row = page.locator('.rel-row', { hasText: '备用卡' }).first()
    await row.getByRole('button', { name: '标记为不再有效' }).click()
    await page.waitForTimeout(400)
    await page.goto('/#/findings')
    const findings = await page.getByTestId('findings-view').innerText()
    return 'SOF suppressed by group after retire: ' + !findings.includes('SINGLE_POINT_OF_FAILURE')
  })

  // G4. 透明度：组列表如实显示已退役成员（缓解：用户能看到组已名存实亡）
  await step('组列表如实显示退役成员', async () => {
    await openNode(page, '订阅账户')
    const detail = await page.getByTestId('node-detail').innerText()
    return 'retired member visible in group context: ' + detail.includes('已终止')
  })
})
