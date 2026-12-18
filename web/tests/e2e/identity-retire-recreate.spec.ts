import { expect, test } from '@playwright/test'
import { PASSWORD, addNode, createVault, openNav, openNode } from './helpers.ts'

/**
 * E2E-L19 「改值 = 退役重建」的合法路径旅程（spec identity-anchor-subtype-v1 §22
 * 性质 1 的唯一合法出路在 UI 上真实可走）：
 * 已确认 identifier 想改值 → UI 上无就地改值入口（不可变语义）→ 归档旧锚点 →
 * §17 重建新锚点（新 identifier）→ 新锚点确认 + 旧锚点归档状态如实。
 */
test.describe.configure({ mode: 'serial' })

test('E2E-L19 改值 = 退役重建旅程', async ({ page }) => {
  await createVault(page)
  await openNav(page, '基础设施')
  // §17 创建 + §22 补录（identifier 已确认）
  await addNode(page, {
    kind: 'identity_anchor',
    name: '旧主号',
    subtype: 'phone',
    identifier: '13900000000',
  })
  await openNode(page, '旧主号')
  const detail = page.getByTestId('node-detail')
  await expect(detail).toContainText('13900000000')
  // 不可变语义：补录区不出现（无就地改值入口）
  await expect(page.getByRole('button', { name: '补录标识值' })).toHaveCount(0)

  // 合法出路第一步：归档旧锚点
  await page.getByRole('button', { name: '归档对象' }).click()
  await expect(detail).toContainText('已归档')

  // 合法出路第二步：§17 重建新锚点（subtype 不由旧锚点推断，用户显式再确认）
  await openNav(page, '基础设施')
  await addNode(page, {
    kind: 'identity_anchor',
    name: '新主号',
    subtype: 'phone',
    identifier: '13911111111',
  })
  await openNode(page, '新主号')
  const newDetail = page.getByTestId('node-detail')
  await expect(newDetail).toContainText('13911111111')

  // 旧锚点归档状态如实（基础设施列表默认隐藏已归档；勾选后如实显示）
  await openNav(page, '基础设施')
  await page.getByLabel(/显示已归档/).check()
  await expect(page.getByTestId('infrastructure-view')).toContainText('旧主号')
  await openNode(page, '旧主号')
  await expect(page.getByTestId('node-detail')).toContainText('已归档')

  // 恢复后的 vault 可用同一口令重新解锁（会话一致性顺手钉住）
  await page.goto('/')
  await page.evaluate(() => undefined)
  // 直接用锁屏/解锁验证 vault 口令仍有效（不改数据）
  await page.reload()
  await expect(page.getByLabel('本地密码')).toBeVisible({ timeout: 30_000 })
  await page.getByLabel('本地密码').fill(PASSWORD)
  await page.getByRole('button', { name: '解锁' }).click()
  await expect(page.locator('#main')).toBeVisible({ timeout: 60_000 })
})
