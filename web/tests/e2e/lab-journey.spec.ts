import { test, expect } from '@playwright/test'
import { createVault, localDateOffset, openNav } from './helpers.ts'

/**
 * 逻辑旅程探针（临时，不入库）：像用户一样走完整路径，逐步报告页面真实状态。
 */
test('E2E-LJ 实验室全旅程', async ({ page }) => {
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

  // 1. 首页空态
  await step('首页空态', async () => {
    await expect(page.getByText('当前没有已记录的基础设施')).toBeVisible()
    return 'empty states visible'
  })

  // 2. 顶栏＋添加对象（新用户最自然的入口）
  await step('顶栏快速添加 → 添加后首页可见性', async () => {
    await page.getByTestId('topbar-add').click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('类型', { exact: true }).selectOption('payment_instrument')
    await dialog.getByLabel('名称', { exact: true }).fill('日常消费卡')
    await dialog.getByLabel('发卡机构（可选）').fill('测试银行')
    await dialog.getByLabel('卡号后四位（可选）').fill('1234')
    await dialog.getByRole('button', { name: '确认添加' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    // 回到「现在」：新对象是否可见？
    const nowText = await page.getByTestId('now-view').innerText()
    return 'now-view contains 新对象: ' + nowText.includes('日常消费卡')
  })

  // 3. 再添加一个账户 + 建立关系
  await step('添加关系', async () => {
    await page.getByTestId('topbar-add').click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('类型', { exact: true }).selectOption('account')
    await dialog.getByLabel('名称', { exact: true }).fill('云盘账户')
    await dialog.getByRole('button', { name: '确认添加' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await openNav(page, '基础设施')
    await page.locator('.table-row', { hasText: '云盘账户' }).first().click()
    await expect(page.getByTestId('node-detail')).toBeVisible()
    await page.getByRole('button', { name: '添加关系' }).click()
    const rel = page.getByRole('dialog')
    await rel.getByLabel('关系类型', { exact: true }).selectOption('funding_source')
    await rel.getByLabel('方向', { exact: true }).selectOption('incoming')
    await rel.getByLabel('另一端对象', { exact: true }).selectOption({ label: '日常消费卡' })
    await rel.getByRole('button', { name: '确认这条关系' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const detail = await page.getByTestId('node-detail').innerText()
    return 'detail shows relation: ' + detail.includes('日常消费卡')
  })

  // 4. 首页关键基础设施现在出现两个对象？
  await step('首页关键基础设施', async () => {
    await openNav(page, '现在')
    const nowText = await page.getByTestId('now-view').innerText()
    return 'now shows both: ' + (nowText.includes('日常消费卡') && nowText.includes('云盘账户'))
  })

  // 5. 实验室：订阅关联真实卡
  await step('实验室订阅关联', async () => {
    await openNav(page, '我')
    await page.getByTestId('lab-enabled').check()
    await page.getByRole('button', { name: '订阅与费用' }).click()
    await page.getByRole('button', { name: '添加订阅' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('订阅名称').fill('云盘会员')
    await dialog.getByLabel('每期金额').fill('30')
    await dialog.getByLabel('扣款对象（已确认支付工具）').selectOption({ label: '日常消费卡' })
    await dialog.getByRole('button', { name: '保存订阅' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const billing = await page.getByTestId('lab-billing-view').innerText()
    return 'billing groups by card: ' + billing.includes('日常消费卡')
  })

  // 6. 日程：今天应有「云盘会员续费」
  await step('日程出现订阅续费', async () => {
    await openNav(page, '我')
    await page.getByRole('button', { name: '日程与提醒' }).click()
    await expect(page.getByTestId('lab-agenda-view')).toBeVisible()
    const agendaText = await page.getByTestId('lab-agenda-view').innerText()
    return 'agenda shows renewal: ' + agendaText.includes('云盘会员续费')
  })

  // 7. 点今天/最近的日历日期 → 事件详情
  await step('日历可点 → 事件详情', async () => {
    const due = page.locator('.calendar-day.due')
    await due.first().click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    const text = await dialog.innerText()
    const hasView = text.includes('查看对象')
    await dialog.getByRole('button', { name: '标记已核对' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    return 'event dialog + 查看对象: ' + hasView
  })

  // 8. 对象详情：卡片的实验室区显示关联订阅
  await step('卡片实验室区显示关联订阅', async () => {
    await openNav(page, '基础设施')
    await page.locator('.table-row', { hasText: '日常消费卡' }).first().click()
    await expect(page.getByTestId('node-detail')).toBeVisible()
    await page.getByTestId('lab-node-tools').waitFor({ state: 'visible' })
    const labText = await page.getByTestId('lab-node-tools').innerText()
    return 'card lab shows subscription: ' + labText.includes('云盘会员')
  })

  // 8b. 手机号对象：充值/保号登记
  await step('手机号充值与保号', async () => {
    await page.getByTestId('topbar-add').click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('类型', { exact: true }).selectOption('identity_anchor')
    await dialog.getByLabel('名称', { exact: true }).fill('测试手机号')
    await dialog
      .getByLabel('身份锚点类型（受治理确认）', { exact: true })
      .selectOption('phone_number')
    await dialog.getByRole('button', { name: '确认添加' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await openNav(page, '基础设施')
    await page.locator('.table-row', { hasText: '测试手机号' }).first().click()
    await expect(page.getByTestId('node-detail')).toBeVisible()
    await page.getByRole('button', { name: '登记充值' }).click()
    const chargeDialog = page.getByRole('dialog')
    await chargeDialog.getByLabel('充值金额（示例）').fill('50')
    await chargeDialog.getByRole('button', { name: '确认登记' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.getByRole('button', { name: '完成保号' }).click()
    const keepDialog = page.getByRole('dialog')
    await keepDialog.getByLabel('下次保号日').fill(localDateOffset(7))
    await keepDialog.getByRole('button', { name: '完成保号' }).last().click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    return 'charge + keep registered'
  })

  // 9. 充值/保号记录可见性 + 保号事件进日程
  await step('维护记录与保号日程', async () => {
    await openNav(page, '我')
    await page.getByRole('button', { name: '回收站' }).click()
    const trashText = await page.getByTestId('lab-trash-view').innerText()
    const recordVisible = trashText.includes('充值登记') && trashText.includes('完成保号')
    await openNav(page, '我')
    await page.getByRole('button', { name: '日程与提醒' }).click()
    const agendaText = await page.getByTestId('lab-agenda-view').innerText()
    return (
      'records on trash page: ' +
      recordVisible +
      ' | agenda has next keep: ' +
      agendaText.includes('号码保号')
    )
  })

  // 10. 变更流程
  await step('变更计划流程', async () => {
    await openNav(page, '变更')
    await page
      .locator('.template-row', { hasText: '更换银行卡' })
      .getByRole('button', { name: '创建计划' })
      .click()
    const dialog = page.getByRole('dialog')
    await dialog
      .getByLabel('2. 选择目标对象', { exact: true })
      .selectOption({ label: '日常消费卡' })
    await dialog.getByRole('button', { name: '创建并分析' }).click()
    await expect(page.getByTestId('plan-view')).toBeVisible({ timeout: 30_000 })
    return 'plan created'
  })

  // 11. 遮蔽开启后的实验室（用顶栏眼睛按钮在当前页切换 —— 真实用户路径）
  await step('遮蔽后实验室不泄漏', async () => {
    await openNav(page, '我')
    await page.getByTestId('topbar-mask').click()
    await page.getByRole('button', { name: '订阅与费用' }).click()
    const billing = await page.getByTestId('lab-billing-view').innerText()
    const leaked = billing.includes('日常消费卡')
    const showsMasked = billing.includes('••••••')
    await page.getByTestId('topbar-mask').click()
    return 'leak: ' + leaked + ' | masked placeholder shown: ' + showsMasked
  })
})
