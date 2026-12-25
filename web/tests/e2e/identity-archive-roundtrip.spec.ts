import { expect, test } from '@playwright/test'
import { PASSWORD, addNode, createVault, openNav, openNode } from './helpers.ts'
import { readFileSync } from 'node:fs'

/**
 * E2E-L22 归档状态与「退役重建」在备份往返中的保真
 * （spec identity-anchor-subtype-v1 §22 性质 1 / §23 性质 4）：
 * 归档旧锚点 → 重建新锚点 → 导出 .depmap → 删除本地 → 恢复 →
 * 归档状态不复活、identifier 原值保真、§23 归档排除语义仍成立。
 */
test.describe.configure({ mode: 'serial' })

test('E2E-L22 归档状态与退役重建在备份往返中保真', async ({ page }) => {
  await createVault(page)
  await openNav(page, '基础设施')
  await addNode(page, {
    kind: 'identity_anchor',
    name: '旧主号',
    subtype: 'phone',
    identifier: '138 0000 0000',
  })
  await openNode(page, '旧主号')
  await page.getByRole('button', { name: '归档对象' }).click()
  await expect(page.getByTestId('node-detail')).toContainText('已归档')

  // §17 重建新锚点（比较键与旧锚点相同，但旧锚点已归档 → 无候选）
  await openNav(page, '基础设施')
  await addNode(page, {
    kind: 'identity_anchor',
    name: '新主号',
    subtype: 'phone',
    identifier: '13800000000',
  })
  await openNode(page, '新主号')
  await expect(page.getByTestId('identity-duplicate-review')).toHaveCount(0)

  // 导出备份
  await openNav(page, '我')
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出 .depmap' }).click()
  const download = await downloadPromise
  const path = await download.path()
  expect(path).toBeTruthy()
  const containerJson = readFileSync(path as string, 'utf8')

  // 删除本地数据 → 从备份恢复
  await page.getByRole('button', { name: '删除本地数据' }).click()
  await page.getByRole('button', { name: '再次点击确认删除' }).click()
  await expect(page.getByRole('button', { name: '创建本地加密空间' })).toBeVisible({
    timeout: 30_000,
  })
  await page.getByRole('button', { name: '从 .depmap 备份恢复' }).click()
  await page.setInputFiles('input[type=file]', {
    name: 'backup.depmap',
    mimeType: 'application/json',
    buffer: Buffer.from(containerJson, 'utf8'),
  })
  await page.getByLabel('备份口令').fill(PASSWORD)
  await page.getByLabel('为这份数据设置本地密码').fill(PASSWORD)
  await page.getByRole('button', { name: '恢复' }).click()
  await expect(page.locator('#main')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByLabel('本地密码')).toHaveCount(0)

  // 恢复后：活跃列表只有新主号，旧主号没有复活
  await openNav(page, '基础设施')
  const infra = page.getByTestId('infrastructure-view')
  await expect(infra).toContainText('新主号')
  await expect(infra).not.toContainText('旧主号')

  // §23 归档排除语义在恢复后仍成立
  await openNode(page, '新主号')
  await expect(page.getByTestId('identity-duplicate-review')).toHaveCount(0)

  // 勾选显示已归档：旧主号如实显示「已归档」且 identifier 原值保真
  // （openNav 会重置 includeArchived，因此直接点当前列表行进入详情）
  await openNav(page, '基础设施')
  await page.getByLabel(/显示已归档/).check()
  await expect(infra).toContainText('旧主号')
  await expect(infra).toContainText('已归档')
  await infra.locator('.table-row', { hasText: '旧主号' }).first().click()
  const detail = page.getByTestId('node-detail')
  await expect(detail).toContainText('已归档')
  await expect(detail).toContainText('138 0000 0000')
  await expect(page.getByRole('button', { name: '恢复对象' })).toBeVisible()
})
