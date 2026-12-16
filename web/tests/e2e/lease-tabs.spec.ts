import { expect, test } from '@playwright/test'
import { addNode, createVault, openNav, unlock } from './helpers.ts'

/**
 * E2E-L14 双标签页写者围栏（单写者保证 §19/B2 的端上旅程钉住）。
 *
 * 此前只有 unit（lease.test.ts）覆盖 lease 状态机；真实两标签页旅程
 * （阻断屏 → 心跳续期下仍阻断 → 释放后接管 → 接管后可写）从未在浏览器实测。
 */
test.describe.configure({ mode: 'serial' })

test('E2E-L14 双标签页写者围栏', async ({ page, context }) => {
  // Tab A：建库 + 一条已确认数据
  await createVault(page)
  await openNav(page, '基础设施')
  await addNode(page, { kind: 'account', name: '围栏测试账户' })

  // Tab B（同一浏览器上下文 = 同一份本地存储）：claim 在 TTL+2s 重试窗口内
  // 始终被 A 的心跳续期拒绝 → 显式阻断屏（不是静默降级）
  const pageB = await context.newPage()
  await pageB.goto('/')
  await expect(pageB.getByTestId('lease-blocked')).toBeVisible({ timeout: 25_000 })
  await expect(pageB.getByTestId('lease-blocked')).toContainText('另一个标签页')

  // A 仍活着时点「重新检查」→ 依旧被阻断（A 心跳在续期）
  await pageB.getByRole('button', { name: '重新检查' }).click()
  await expect(pageB.getByTestId('lease-blocked')).toBeVisible({ timeout: 25_000 })

  // A 关闭（pagehide → release + expire）→ B 重新检查后接管
  await page.close()
  await pageB.getByRole('button', { name: '重新检查' }).click()
  await expect(pageB.getByLabel('本地密码')).toBeVisible({ timeout: 30_000 })
  await unlock(pageB)

  // 接管后：A 写的数据可见，且 B 能真实写入（新 epoch 围栏下的写路径）
  await openNav(pageB, '基础设施')
  await expect(pageB.getByTestId('infrastructure-view')).toContainText('围栏测试账户')
  await addNode(pageB, { kind: 'service', name: '接管后新增服务' })
  await expect(pageB.getByTestId('infrastructure-view')).toContainText('接管后新增服务')
})
