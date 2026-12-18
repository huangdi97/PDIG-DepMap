import { expect, test } from '@playwright/test'
import { PASSWORD, addNode, createVault, openNav, openNode } from './helpers.ts'

/**
 * E2E-L18 身份治理数据备份往返保真（spec identity-anchor-subtype-v1 §11
 * "subtype survives backup/restore" 的端到端补全）：
 * §17 创建（subtype-only）→ §21 分类修正 → §22 补录 identifier → 导出 →
 * 删除本地 → 恢复 → 三项治理结果在恢复后的 Reality 中逐一保真
 * （subtype 修正存活、identifier 存活、subtype gate 语义存活）。
 */
test.describe.configure({ mode: 'serial' })

test('E2E-L18 身份治理数据备份往返保真', async ({ page }) => {
  await createVault(page)

  // §17 创建：other_identity（subtype-only，无 identifier）
  await openNav(page, '基础设施')
  await addNode(page, { kind: 'identity_anchor', name: '往返锚点', subtype: 'other' })
  await openNode(page, '往返锚点')
  await expect(page.getByTestId('node-detail')).toContainText('其他身份')

  // §21 分类修正：other → phone
  await page
    .getByTestId('identity-edit-entry')
    .getByRole('button', { name: '修正身份类型' })
    .click()
  const edit = page.getByRole('dialog')
  await edit.getByLabel('身份类型', { exact: true }).selectOption({ label: '手机号' })
  await edit.getByRole('button', { name: '保存' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // §22 补录 identifier（一次性）
  await page.getByRole('button', { name: '补录标识值' }).click()
  const add = page.getByRole('dialog')
  await add.getByLabel('号码', { exact: true }).fill('13900000000')
  await add.getByRole('button', { name: '确认补录' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // 导出备份（含三项治理结果）
  await openNav(page, '我')
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出 .depmap' }).click()
  const download = await downloadPromise
  const path = await download.path()
  expect(path).toBeTruthy()
  const { readFileSync } = await import('node:fs')
  const containerJson = readFileSync(path as string, 'utf8')

  // 删除本地数据 → 回到 onboarding
  await page.getByRole('button', { name: '删除本地数据' }).click()
  await page.getByRole('button', { name: '再次点击确认删除' }).click()
  await expect(page.getByRole('button', { name: '创建本地加密空间' })).toBeVisible({
    timeout: 30_000,
  })

  // 从备份恢复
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

  // 恢复后：三项治理结果逐一保真
  await openNode(page, '往返锚点')
  const detail = page.getByTestId('node-detail')
  // §21 存活：subtype 修正在恢复后的 Reality 中保真
  await expect(detail).toContainText('手机号')
  // §22 存活：identifier 保真（未开遮蔽，明文可见）
  await expect(detail).toContainText('13900000000')
  // 补录区不出现（一次性语义在恢复后仍成立）
  await expect(page.getByRole('button', { name: '补录标识值' })).toHaveCount(0)
  // subtype gate 语义存活：更换手机号模板出现
  await expect(detail).toContainText('更换手机号')
})
