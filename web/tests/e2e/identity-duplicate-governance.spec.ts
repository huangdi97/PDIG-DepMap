import { expect, test } from '@playwright/test'
import { addNode, createVault, openNav, openNode } from './helpers.ts'

/**
 * E2E-L21 §23 重复候选与 §21/§22 治理写路径的联动 + 隐私遮蔽边界：
 * - §22 补录 identifier 之前无候选；补录后按比较键出现只读审查；
 * - 遮蔽下候选名不进入可见文本（与 §23 性质 5 / 隐私边界一致）；
 * - §21 修正 subtype 后候选按新 subtype 重算（identifier 原值保真）。
 */

test('E2E-L21a §22 补录后重复候选出现，遮蔽下不泄漏候选明文', async ({ page }) => {
  await createVault(page)
  await openNav(page, '基础设施')
  await addNode(page, {
    kind: 'identity_anchor',
    name: '主号 甲',
    subtype: 'phone',
    identifier: '138 0000 0000',
  })
  await addNode(page, { kind: 'identity_anchor', name: '主号 乙', subtype: 'phone' })

  // 未补录 identifier：比较键为 null，无候选（宁可漏报）
  await openNode(page, '主号 乙')
  const review = page.getByTestId('identity-duplicate-review')
  await expect(review).toHaveCount(0)

  // §22 补录：与原值仅排版不同 → 候选出现，系统不自动合并
  await page.getByRole('button', { name: '补录标识值' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('号码', { exact: true }).fill('13800000000')
  await dialog.getByRole('button', { name: '确认补录' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(review).toBeVisible()
  await expect(review).toContainText('系统不会自动合并')
  await expect(review).toContainText('主号 甲')

  // 遮蔽下回到同一详情：候选名经 Sensitive 渲染，不泄漏明文
  const detailUrl = page.url()
  await openNav(page, '我')
  await page.getByLabel('隐私遮蔽（名称、机构、账号标签）').check()
  await page.goto(detailUrl)
  await expect(review).toBeVisible()
  await expect(review).toContainText('••••••')
  await expect(review).not.toContainText('主号 甲')
})

test('E2E-L21b §21 修正分类后重复候选按新 subtype 重算', async ({ page }) => {
  await createVault(page)
  await openNav(page, '基础设施')
  await addNode(page, {
    kind: 'identity_anchor',
    name: '原始号码',
    subtype: 'phone',
    identifier: 'same@example.com',
  })
  await addNode(page, {
    kind: 'identity_anchor',
    name: '同值邮箱',
    subtype: 'email',
    identifier: 'same@example.com',
  })

  // subtype 不同 → 即使原始字符串相同也不互为候选（§23 性质 3）
  await openNode(page, '原始号码')
  await expect(page.getByTestId('identity-duplicate-review')).toHaveCount(0)

  // §21 显式修正 phone → email：identifier 原值保真，候选按新 subtype 重算
  await page
    .getByTestId('identity-edit-entry')
    .getByRole('button', { name: '修正身份类型' })
    .click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('身份类型', { exact: true }).selectOption({ label: '邮箱' })
  await dialog.getByRole('button', { name: '保存' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByTestId('node-detail')).toContainText('same@example.com')

  const review = page.getByTestId('identity-duplicate-review')
  await expect(review).toBeVisible()
  await expect(review).toContainText('同值邮箱')
  await expect(review).not.toContainText('原始号码')
})
