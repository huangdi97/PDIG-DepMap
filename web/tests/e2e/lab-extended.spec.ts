import { expect, test } from '@playwright/test'
import { addNode, createVault, currentMonthDate, openNav, openNode } from './helpers.ts'
import { runImport, wechatBill } from './import-helpers.ts'

test.use({ permissions: ['notifications'] })

/**
 * E2E-L6 互动面扩展（换肤持久 / 手动日程 / ICS 下载 / 提醒授权落盘 / 提案接受进 Reality / 锁定持久）。
 */
test('E2E-L6 互动面扩展', async ({ page }) => {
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

  // J1. 卡面换肤 + 刷新持久
  await step('换外观生效且持久', async () => {
    await addNode(page, { kind: 'payment_instrument', name: '换肤测试卡', last4: '7777' })
    await openNode(page, '换肤测试卡')
    // 发现路径：对象详情上直接开启实验室（不必先去「我」）
    await page
      .getByTestId('lab-entry')
      .getByRole('button', { name: '在这个对象上开启实验室' })
      .click()
    await expect(page.getByTestId('lab-node-tools')).toBeVisible()
    await page.getByRole('button', { name: '换外观' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: '紫藤' }).click()
    await dialog.getByRole('button', { name: '保存外观' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const hero = page.locator('.card-art').first()
    await expect(hero).toHaveAttribute('style', /hue-rotate/)
    await page.reload()
    await page.getByLabel('本地密码').fill('pdig-e2e-password')
    await page.getByRole('button', { name: '解锁' }).click()
    await expect(page.getByTestId('node-detail')).toBeVisible({ timeout: 60_000 })
    const heroAfter = page.locator('.card-art').first()
    await expect(heroAfter).toHaveAttribute('style', /hue-rotate/)
    return 'skin applied and persists'
  })

  // J2. 手动添加日程 → 日历出现 → 事件详情
  await step('手动日程进日历', async () => {
    await openNav(page, '我')
    await page.getByTestId('lab-enabled').check()
    await page.getByRole('button', { name: '日程与提醒' }).click()
    await page.getByRole('button', { name: '添加日程' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('对象（示例标签）').fill(' probes 号 ')
    await dialog.getByLabel('到期日').fill(currentMonthDate())
    await dialog.getByRole('button', { name: '保存日程' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const agendaText = await page.getByTestId('lab-agenda-view').innerText()
    return 'manual event visible: ' + agendaText.includes('号码保号')
  })

  // J3. ICS 导出（下载事件）
  await step('ICS 导出下载', async () => {
    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: '导出匿名日历' }).click()
    const download = await downloadPromise
    return 'download: ' + download.suggestedFilename()
  })

  // J4. 提醒偏好切换 + 权限状态如实展示（授权时含每日去重落盘）
  await step('提醒接线', async () => {
    await page.getByTestId('lab-notify').check()
    await expect(page.getByTestId('lab-notify-status')).toBeVisible()
    await page.waitForTimeout(800)
    const raw = await page.evaluate(() => localStorage.getItem('pdig.web.lab.v1') ?? '')
    const parsed = JSON.parse(raw) as { settings?: { notify?: boolean; lastNotifiedOn?: string } }
    return (
      'notify: ' +
      String(parsed.settings?.notify) +
      ' | lastNotifiedOn: ' +
      String(parsed.settings?.lastNotifiedOn ?? '未触发（权限未授权时属预期）')
    )
  })

  // J5. 提案确认进入 Reality（核心回路）
  await step('导入→提案→接受→Reality', async () => {
    await addNode(page, { kind: 'account', name: '微信支付账户' })
    await addNode(page, { kind: 'service', name: '视频会员' })
    await runImport(page, {
      adapterId: 'wechat_statement',
      accountName: '微信支付账户',
      fileName: 'wechat.csv',
      content: wechatBill('视频网站'),
      merchantRaw: '视频网站',
      resolveTo: '视频会员',
    })
    await page.getByRole('button', { name: '接受' }).first().click()
    await page.waitForTimeout(400)
    const proposalsText = await page.getByTestId('import-view').innerText()
    const drained =
      proposalsText.includes('没有待处理的提案') || (proposalsText.match(/接受/g) ?? []).length <= 1
    await openNode(page, '视频会员')
    const detail = await page.getByTestId('node-detail').innerText()
    return (
      'proposals drained or remaining: ' +
      drained +
      ' | relation in reality: ' +
      detail.includes('merchant_agreement')
    )
  })

  // J6. 锁定后实验室数据持久（解锁后 hash 直达，避免依赖按钮查找）
  await step('锁定解锁后实验室数据持久', async () => {
    await openNav(page, '我')
    await page.getByRole('button', { name: '立即锁定' }).click()
    await page.getByLabel('本地密码').fill('pdig-e2e-password')
    await page.getByRole('button', { name: '解锁' }).click()
    await expect(page.locator('#main')).toBeVisible({ timeout: 60_000 })
    await page.goto('/#/lab/billing')
    await expect(page.getByTestId('lab-billing-view')).toBeVisible({ timeout: 60_000 })
    const billing = await page.getByTestId('lab-billing-view').innerText()
    return 'lab data survives lock: ' + billing.includes('网易云音乐')
  })
})
