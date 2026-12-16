import { expect, test } from '@playwright/test'
import { createVault, openNav, unlock } from './helpers.ts'

/**
 * E2E-L13 自动锁定：唯一无 E2E 覆盖的锁定旅程。
 *
 * UI 选项最小是 5 分钟，真实等待不可行；这里用 prefs 读取契约（localStorage
 * `pdig.web.prefs.v1` 接受任意正数分钟）播种 0.05 分钟（≈3s）来驱动真实 timer，
 * 锁定路径（timer → lock() → 锁定屏 → 解锁恢复）是端到端真实执行的。
 */
test.describe.configure({ mode: 'serial' })

const AUTO_LOCK_PREFS = (): void => {
  localStorage.setItem(
    'pdig.web.prefs.v1',
    JSON.stringify({ privacyMask: false, autoLockMinutes: 0.05 }),
  )
}

test('E2E-L13a 自动锁定（真实 vault）：到期锁定 → 解锁恢复', async ({ page }) => {
  await page.addInitScript(AUTO_LOCK_PREFS)
  await createVault(page)

  // 到期（≈3s 空闲）→ 锁定屏
  await page.waitForTimeout(5_500)
  await expect(page.getByLabel('本地密码')).toBeVisible()

  // 解锁后应用功能如常；随即把自动锁定关掉，避免后续断言被再次锁定打断
  await unlock(page)
  await openNav(page, '我')
  await page.getByLabel('自动锁定', { exact: true }).selectOption('0')
  await openNav(page, '现在')
  await expect(page.getByTestId('now-view')).toBeVisible()
})

test('E2E-L13b 自动锁定 = 0（真实 UI 选项）：标签页打开期间不锁定', async ({ page }) => {
  await createVault(page)
  await openNav(page, '我')
  await page.getByLabel('自动锁定', { exact: true }).selectOption('0')
  await openNav(page, '现在')
  await expect(page.getByTestId('now-view')).toBeVisible()
  await page.waitForTimeout(4_000)
  await expect(page.getByTestId('now-view')).toBeVisible()
  await expect(page.getByLabel('本地密码')).toHaveCount(0)
})

test('E2E-L13c demo 数据豁免自动锁定', async ({ page }) => {
  await page.addInitScript(AUTO_LOCK_PREFS)
  await page.goto('/?demo=1')
  await expect(page.getByTestId('now-view')).toBeVisible({ timeout: 60_000 })
  await page.waitForTimeout(5_500)
  await expect(page.getByTestId('now-view')).toBeVisible()
  await expect(page.getByLabel('本地密码')).toHaveCount(0)
})
