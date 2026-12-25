import { expect, test } from '@playwright/test'
import { createVault } from './helpers.ts'

/**
 * E2E-L14b 阻断页租约诊断与失效租约自助恢复：
 * - 活写者仍心跳时，阻断页如实显示「租约仍有效」，不提供绕过围栏的按钮；
 * - 写者异常退出留下过期租约时，阻断页检测到「租约已失效」，
 *   用户可一键清除失效租约并重试（原子事务复核，不绕过活写者）。
 */
test.describe.configure({ mode: 'serial' })

test('E2E-L14b 阻断页租约诊断与失效租约自助恢复', async ({ page, context }) => {
  await createVault(page)

  const pageB = await context.newPage()
  await pageB.goto('/')
  await expect(pageB.getByTestId('lease-blocked')).toBeVisible({ timeout: 25_000 })
  await expect(pageB.getByTestId('lease-status')).toContainText('租约仍有效')
  await expect(pageB.getByRole('button', { name: '清除失效租约并重试' })).toHaveCount(0)
  await expect(pageB.getByRole('button', { name: '重新检查' })).toBeVisible()

  // 关闭 Tab A（正常释放），等它的异步 pagehide/release/expire 事务结束
  // （不同浏览器下可能是删除记录或把 expiresAt 置 0，两者都不是「仍有效」）
  await page.close()
  await expect
    .poll(async () => pageB.getByTestId('lease-status').innerText(), { timeout: 10_000 })
    .not.toContain('租约仍有效')
  await pageB.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('pdig-web')
        req.onsuccess = () => {
          const tx = req.result.transaction('lease', 'readwrite')
          const store = tx.objectStore('lease')
          const get = store.get('lease')
          get.onsuccess = () => {
            const record = get.result as { ownerId: string; epoch: number } | undefined
            store.put({
              id: 'lease',
              ownerId: record?.ownerId ?? 'owner-stale',
              epoch: record?.epoch ?? 1,
              expiresAt: Date.now() - 1000,
              updatedAt: new Date(Date.now() - 7000).toISOString(),
            })
          }
          tx.oncomplete = () => resolve()
          tx.onerror = () => reject(tx.error)
        }
        req.onerror = () => reject(req.error)
      }),
  )

  await expect(pageB.getByTestId('lease-status')).toContainText('租约已失效', { timeout: 10_000 })
  await pageB.getByRole('button', { name: '清除失效租约并重试' }).click()

  // 失效租约清除后重新接管：进入锁屏（vault 仍在，数据未受影响）
  await expect(pageB.getByLabel('本地密码')).toBeVisible({ timeout: 30_000 })
})
