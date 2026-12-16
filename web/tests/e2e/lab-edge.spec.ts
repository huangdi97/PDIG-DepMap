import { expect, test } from '@playwright/test'
import { createVault, openNav } from './helpers.ts'

/** 旅程三（临时探针）：深链越权 / 归档关联边角 / ?lab=1。 */
test('JOURNEY3 深链与边角', async ({ page }) => {
  /** goto 会因 search 变化整页刷新并回到锁定态；按需解锁并等主区可见。 */
  const gotoUnlocked = async (url: string): Promise<void> => {
    await page.goto(url)
    await expect(page.getByLabel('本地密码').or(page.locator('#main'))).toBeVisible({
      timeout: 60_000,
    })
    const locked = await page.getByLabel('本地密码').isVisible()
    if (locked) {
      await page.getByLabel('本地密码').fill('pdig-e2e-password')
      await page.getByRole('button', { name: '解锁' }).click()
    }
    await expect(page.locator('#main')).toBeVisible({ timeout: 60_000 })
  }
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

  // K1. 实验室关闭时深链直达 —— 「我」页承诺「关闭时不渲染任何内容」
  await step('关闭态深链应被拦', async () => {
    await page.goto('/#/lab/billing')
    await page.waitForTimeout(800)
    const body = await page.locator('#main').innerText()
    // 期望：看到未开启提示；实际（修复前）：完整实验室内容直接渲染
    return (
      'shows full lab while disabled: ' +
      (body.includes('当月预计订阅') || body.includes('所有订阅'))
    )
  })

  // K2. ?lab=1 自动开启（整页刷新后需解锁）
  await step('?lab=1 自动开启', async () => {
    await gotoUnlocked('/?lab=1#/lab/billing')
    await expect(page.getByTestId('lab-banner')).toBeVisible({ timeout: 30_000 })
    return 'query param enables lab: true'
  })

  // K3. 关联卡归档后，编辑订阅的下拉显示（卡先建后归档）
  await step('归档关联卡的编辑显示', async () => {
    await openNav(page, '基础设施')
    await page.getByRole('button', { name: '添加对象' }).first().click()
    const addDialog = page.getByRole('dialog')
    await addDialog.getByLabel('类型', { exact: true }).selectOption('payment_instrument')
    await addDialog.getByLabel('名称', { exact: true }).fill('将被归档的卡')
    await addDialog.getByRole('button', { name: '确认添加' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await gotoUnlocked('/#/lab/billing')
    await page.getByRole('button', { name: '添加订阅' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('订阅名称').fill('边角订阅')
    await dialog.getByLabel('每期金额').fill('10')
    await dialog.getByLabel('扣款对象（已确认支付工具）').selectOption({ label: '将被归档的卡' })
    await dialog.getByRole('button', { name: '保存订阅' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    // 归档那张卡
    await openNav(page, '基础设施')
    await page.locator('.table-row', { hasText: '将被归档的卡' }).first().click()
    await page.getByRole('button', { name: '归档对象' }).click()
    await page.waitForTimeout(400)
    // 回到订阅编辑
    await gotoUnlocked('/#/lab/billing')
    await page.locator('.material-row', { hasText: '边角订阅' }).first().click()
    const editDialog = page.getByRole('dialog')
    const selectText = await editDialog
      .getByLabel('扣款对象（已确认支付工具）')
      .inputValue()
      .catch(() => 'N/A')
    const visibleText = await editDialog.innerText()
    return (
      'select keeps archived link: ' + (visibleText.includes('将被归档的卡') || selectText !== '')
    )
  })
})
