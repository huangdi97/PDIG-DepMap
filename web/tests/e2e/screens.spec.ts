import { expect, test } from '@playwright/test'
import { addNode, createVault, openNav } from './helpers.ts'

/**
 * E2E-27..31 —— 四屏收口（Records / Import / Search / Me）。
 *
 * 每条都同时断言「空态」与「未确认不出现」的语义：
 * - 记录是证据不是流水（没有金额/单号/逐笔行）；
 * - 导入只产生提案，原始交易行不进 DOM，未确认的东西不出现在 Reality 视图里；
 * - 搜索结果必须标注来源与确认状态（confirmed / projection / derived / evidence）；
 * - 「我」是身份锚点 / 地区事实 / 维护资料的入口，空态明确写「未记录 ≠ 没有」。
 */

const RAW_CANARY = 'RAWROW-CANARY-9977'

function wechatCsvWithCanary(): string {
  const head = [
    '微信支付账单明细,,,,,,,',
    '微信支付账单明细,起始时间:[2026-01-01 00:00:00]  终止时间:[2026-03-31 23:59:59],,,,,,,',
    '共3笔记录,,,,,,,',
    '交易时间,交易类型,交易对方,商品,收/支,金额(元),支付方式,当前状态,交易单号,商户单号,备注',
  ]
  const rows = ['2026-01-15 10:23:00', '2026-02-15 10:23:00', '2026-03-15 10:23:00'].map(
    (date, index) =>
      `${date},商户消费,订阅视频服务,VIP会员连续包月,支出,¥25.00,招商银行信用卡(4417),支付成功,${RAW_CANARY}${index},${RAW_CANARY}-M${index},${RAW_CANARY}-NOTE`,
  )
  return [...head, ...rows].join('\n')
}

test('E2E-27 Records：按对象分组，证据 ≠ 流水，三个时间独立', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/?demo=1#/records')
  await expect(page.getByTestId('records-view')).toBeVisible({ timeout: 60_000 })

  // 语义：这里是证据与判断，不是交易流水。
  await expect(page.getByTestId('records-view')).toContainText('证据与判断，不是流水')
  await expect(page.getByTestId('records-view')).toContainText('不是交易流水')
  await expect(page.getByTestId('records-disclaimer')).toContainText('没有记录不代表没有发生')

  // 分组：至少一个对象分组，归属由 Core 给出（data-node-id 非空）。
  const groups = page.getByTestId('record-group')
  await expect(groups.first()).toBeVisible()
  expect(await groups.count()).toBeGreaterThan(0)
  const nodeIds = await groups.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute('data-node-id') ?? ''),
  )
  expect(nodeIds.some((id) => id !== '')).toBe(true)

  // 三个时间：发生时间缺失时如实写「发生时间未记录」，不拿记录时间补。
  await expect(page.getByTestId('occurred-at').first()).toBeVisible()
  await expect(page.getByTestId('records-view')).toContainText('记录时间')
  await expect(page.getByTestId('records-view')).toContainText('验证时间')

  // 不是流水：整屏不出现金额符号（演示现实里没有金额，导入也不落库）。
  const html = await page.locator('body').innerHTML()
  expect(html).not.toContain('¥')
})

test('E2E-28 Records 空态：未记录 ≠ 不存在，未确认对象不出现', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await createVault(page)
  await openNav(page, '记录')
  await expect(page.getByTestId('records-view')).toBeVisible({ timeout: 30_000 })

  // 新库里没有任何已确认对象：记录只可能是未归属的来源/到期项，绝不出现对象归属。
  const nodeIds = await page
    .getByTestId('record-group')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-node-id') ?? ''))
  expect(nodeIds.every((id) => id === '')).toBe(true)

  // 空态（选一个确实没有记录的类别）：显式写「未记录 ≠ 不存在」。
  await page.getByRole('tab', { name: /现实漂移/ }).click()
  await expect(page.getByTestId('records-empty')).toContainText('当前没有记录')
  await expect(page.getByTestId('records-empty')).toContainText('没有记录不代表没有发生')
  await expect(page.getByTestId('record-group')).toHaveCount(0)
})

test('E2E-29 Import：审查动线、原始行不入 DOM、未确认不出现在 Reality', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await createVault(page)
  await openNav(page, '基础设施')
  await addNode(page, { kind: 'account', name: '导入归属账户' })
  await addNode(page, { kind: 'service', name: '订阅视频服务' })

  await page.goto('/#/import')
  await expect(page.getByTestId('import-view')).toBeVisible({ timeout: 30_000 })

  // 动线说明 + 空态
  await expect(page.getByTestId('import-flow')).toContainText('本机会话内存')
  await expect(page.getByTestId('import-flow')).toContainText('指纹去重')
  await expect(page.getByTestId('import-flow')).toContainText('建议（Proposal）')
  await expect(page.getByTestId('import-view')).toContainText('没有待处理的提案')

  await page.getByLabel('数据来源', { exact: true }).selectOption('wechat_statement')
  await page.getByLabel('账单归属账户', { exact: true }).selectOption({ label: '导入归属账户' })
  await page.setInputFiles('input[type=file]', {
    name: 'wechat-bill.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(wechatCsvWithCanary(), 'utf8'),
  })
  await page.getByRole('button', { name: '开始解析' }).click()

  const merchantRow = page.locator('.merchant-row', { hasText: '订阅视频服务' }).first()
  await expect(merchantRow).toBeVisible({ timeout: 30_000 })
  // 原始交易行（单号 / 备注 / 金额）绝不进 DOM：只保留聚合计数与商户级名称。
  const afterParse = await page.locator('body').innerHTML()
  expect(afterParse).not.toContain(RAW_CANARY)
  expect(afterParse).not.toContain('¥25.00')

  await merchantRow.getByLabel('对应对象', { exact: true }).selectOption({ label: '订阅视频服务' })
  await page.getByRole('button', { name: '确认并生成提案' }).click()
  await expect(page.getByText('提案（未进入 Reality）')).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('.proposal-row').first()).toContainText('pending')

  const afterFinalize = await page.locator('body').innerHTML()
  expect(afterFinalize).not.toContain(RAW_CANARY)

  // 未确认不出现：提案没有变成依赖，Reality 的已确认关系仍然是 0。
  await openNav(page, '现在')
  await expect(page.getByTestId('now-view')).toBeVisible()
  const confirmedDependencies = page.locator('.facts-row .fact', { hasText: '已确认关系' })
  await expect(confirmedDependencies).toContainText('0')

  await page.goto('/#/infrastructure')
  await expect(page.getByTestId('infrastructure-view')).toBeVisible()
  await page.locator('.table-row', { hasText: '订阅视频服务' }).first().click()
  await expect(page.getByTestId('node-detail')).toBeVisible()
  await expect(page.getByTestId('node-detail')).not.toContainText('merchant_agreement')
})

test('E2E-30 Search：结果标注来源与确认状态（未确认不冒充现实）', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/?demo=1#/infrastructure')
  await expect(page.getByTestId('infrastructure-view')).toBeVisible({ timeout: 60_000 })

  await page.keyboard.press('Control+k')
  const overlay = page.getByRole('dialog', { name: '全局搜索' })
  await expect(overlay).toBeVisible()
  await overlay.getByRole('textbox', { name: '搜索' }).fill('示例')
  await expect(overlay.locator('.search-row').first()).toBeVisible({ timeout: 30_000 })

  // 每条结果都带来源 + 确认状态；对象只能是「已确认现实」。
  const rows = overlay.locator('.search-row')
  const rowCount = await rows.count()
  expect(rowCount).toBeGreaterThan(0)
  await expect(overlay.getByTestId('search-source')).toHaveCount(rowCount)
  await expect(overlay.getByTestId('search-confirmation')).toHaveCount(rowCount)

  const pairs = await rows.evaluateAll((nodes) =>
    nodes.map((node) => ({
      type: (node.querySelector('.search-type')?.textContent ?? '').trim(),
      source: (node.querySelector('[data-testid="search-source"]')?.textContent ?? '').trim(),
      confirmation: (
        node.querySelector('[data-testid="search-confirmation"]')?.textContent ?? ''
      ).trim(),
    })),
  )
  for (const pair of pairs) {
    if (pair.type === '对象') {
      expect(pair.source).toBe('现实')
      expect(pair.confirmation).toBe('已确认现实')
    }
  }

  // 变更计划是投影，不是已经发生的事实。
  await overlay.getByRole('textbox', { name: '搜索' }).fill('更换')
  await expect(overlay.locator('.search-row').first()).toBeVisible({ timeout: 30_000 })
  const planRow = overlay.locator('.search-row', { hasText: '变更' }).first()
  await expect(planRow).toBeVisible()
  await expect(planRow.getByTestId('search-confirmation')).toContainText('计划投影（未发生）')
})

test('E2E-31 Me：身份锚点 / 地区事实 / 维护资料入口 + 空态', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/?demo=1#/me')
  await expect(page.getByTestId('me-view')).toBeVisible({ timeout: 60_000 })

  const materials = page.getByTestId('me-materials')
  await expect(materials).toBeVisible()
  await expect(materials).toContainText('身份锚点')
  await expect(materials).toContainText('地区事实')
  await expect(materials).toContainText('维护资料')
  await expect(materials).toContainText('未记录 ≠ 没有')
  // 演示现实有 4 个身份锚点（手机号 ×3 + 邮箱），都能作为入口。
  await expect(materials.locator('.material-row')).toHaveCount(4)
  await expect(materials.locator('.material-row').first()).toContainText('手机号（已确认）')

  // 空态：删除示例数据后重新建库，仍然明确写「未记录 ≠ 没有」。
  await page.getByRole('button', { name: '删除本地数据' }).click()
  await page.getByRole('button', { name: '再次点击确认删除' }).click()
  await expect(page.getByRole('button', { name: '创建本地加密空间' })).toBeVisible({
    timeout: 30_000,
  })
  await createVault(page)
  await openNav(page, '我')
  await expect(page.getByTestId('me-materials')).toBeVisible()
  await expect(page.getByTestId('me-materials-empty')).toContainText('没有记录不代表')
})

test('E2E-32 Demo 导入：会话摘要与待处理提案可见，原始交易行不进 DOM', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/?demo=1#import')
  await expect(page.getByTestId('import-view')).toBeVisible({ timeout: 60_000 })
  // 摘要全部来自 Core 的 lastSession，不是界面编的数字。
  await expect(
    page.getByText(/最近一次导入会话：generic_csv · 原始 7 条 · 新增 7 · 重复 0 · 提案 2 · 错误 0/),
  ).toBeVisible()
  // 提案在这里等待接受/拒绝：Proposal ≠ Reality。
  await expect(page.getByRole('button', { name: '接受' }).first()).toBeVisible()
  // 原始交易行（金额、摘要）绝不出现在 DOM。
  await expect(page.getByText('订阅扣款')).toHaveCount(0)
})
