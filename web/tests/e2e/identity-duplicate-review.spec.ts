import { expect, test } from '@playwright/test'
import { addNode, createVault, openNav, openNode } from './helpers.ts'

/**
 * E2E-L20 身份标识重复候选（spec identity-anchor-subtype-v1 §23）：
 * 同 subtype + 同比较键的其他活跃锚点 → 只读「可能重复」审查提示；
 * 系统不自动合并、不改写原始值；归档后候选消失；不同 subtype / local 大小写不误报。
 */
test.describe.configure({ mode: 'serial' })

test('E2E-L20 身份标识重复候选（审查，不自动合并）', async ({ page }) => {
  await createVault(page)
  await openNav(page, '基础设施')

  // 1. 第一个手机号锚点：无候选
  await addNode(page, {
    kind: 'identity_anchor',
    name: '主号 甲',
    subtype: 'phone',
    identifier: '138 0000 0000',
  })
  await openNode(page, '主号 甲')
  await expect(page.getByTestId('node-detail')).toContainText('138 0000 0000')
  await expect(page.getByTestId('identity-duplicate-review')).toHaveCount(0)

  // 2. 同号码不同排版写法（分隔符被忽略）→ 第二个锚点出现重复候选审查
  await openNav(page, '基础设施')
  await addNode(page, {
    kind: 'identity_anchor',
    name: '主号 乙',
    subtype: 'phone',
    identifier: '13800000000',
  })
  await openNode(page, '主号 乙')
  const review = page.getByTestId('identity-duplicate-review')
  await expect(review).toBeVisible()
  await expect(review).toContainText('可能重复的身份锚点')
  await expect(review).toContainText('系统不会自动合并')
  await expect(review.getByTestId('identity-duplicate-link')).toContainText('主号 甲')

  // 3. 点候选链接 → 对方详情同样显示当前对象（双向审查）
  await review.getByTestId('identity-duplicate-link').click()
  await expect(page.getByTestId('node-detail')).toContainText('主号 甲')
  const otherReview = page.getByTestId('identity-duplicate-review')
  await expect(otherReview).toBeVisible()
  await expect(otherReview.getByTestId('identity-duplicate-link')).toContainText('主号 乙')

  // 4. 不静默合并：两个对象都还在基础设施列表
  await openNav(page, '基础设施')
  const list = page.getByTestId('infrastructure-view')
  await expect(list).toContainText('主号 甲')
  await expect(list).toContainText('主号 乙')

  // 5. 不误报：不同号码无候选；email 域名大小写不敏感、local part 不重写
  await addNode(page, {
    kind: 'identity_anchor',
    name: '主号 丙',
    subtype: 'phone',
    identifier: '13900000000',
  })
  await openNode(page, '主号 丙')
  await expect(page.getByTestId('identity-duplicate-review')).toHaveCount(0)

  await openNav(page, '基础设施')
  await addNode(page, {
    kind: 'identity_anchor',
    name: '邮箱 一',
    subtype: 'email',
    identifier: 'Alice@Example.com',
  })
  await openNode(page, '邮箱 一')
  await expect(page.getByTestId('identity-duplicate-review')).toHaveCount(0)

  await openNav(page, '基础设施')
  await addNode(page, {
    kind: 'identity_anchor',
    name: '邮箱 二',
    subtype: 'email',
    identifier: 'Alice@example.COM',
  })
  await openNode(page, '邮箱 二')
  await expect(page.getByTestId('identity-duplicate-review')).toContainText('邮箱 一')

  await openNav(page, '基础设施')
  await addNode(page, {
    kind: 'identity_anchor',
    name: '邮箱 三',
    subtype: 'email',
    identifier: 'alice@example.com',
  })
  await openNode(page, '邮箱 三')
  await expect(page.getByTestId('identity-duplicate-review')).toHaveCount(0)

  // 6. 归档旧锚点后不再是候选（退役重建是改值的合法路径）
  await openNode(page, '主号 甲')
  await page.getByRole('button', { name: '归档对象' }).click()
  await expect(page.getByTestId('node-detail')).toContainText('已归档')
  await openNode(page, '主号 乙')
  await expect(page.getByTestId('identity-duplicate-review')).toHaveCount(0)
})
