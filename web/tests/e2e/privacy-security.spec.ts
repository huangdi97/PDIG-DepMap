import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  PASSWORD,
  addNode,
  addRelation,
  createVault,
  lockFromRail,
  openNav,
  openNode,
  unlock,
} from './helpers.ts'

test.describe.configure({ mode: 'serial' })

test('E2E-10 隐私遮蔽：可见文本 / aria-label / title / 搜索都不泄漏', async ({ page }) => {
  await createVault(page)
  await openNav(page, '基础设施')
  await addNode(page, { kind: 'identity_anchor', name: '隐私测试手机号', subtype: 'phone' })

  await openNav(page, '我')
  await page.getByLabel('隐私遮蔽（名称、机构、账号标签）').check()

  await openNav(page, '基础设施')
  const view = page.getByTestId('infrastructure-view')
  await expect(view).not.toContainText('隐私测试手机号')
  await expect(view).toContainText('••••••')

  // DOM 属性不得泄漏
  const html = await page.locator('body').innerHTML()
  expect(html).not.toContain('隐私测试手机号')

  // 搜索也遮蔽
  await page.keyboard.press('Control+k')
  const overlay = page.getByRole('dialog', { name: '全局搜索' })
  await expect(overlay).toBeVisible()
  await overlay.getByRole('textbox', { name: '搜索' }).fill('隐私测试')
  await expect(page.getByTestId('search-masked')).toBeVisible()
  const overlayHtml = await overlay.innerHTML()
  expect(overlayHtml).not.toContain('隐私测试手机号')
})

test('E2E-11 备份导出 → 删除本地数据 → 恢复（深等价）', async ({ page }) => {
  await createVault(page)
  await openNav(page, '基础设施')
  await addNode(page, { kind: 'payment_instrument', name: '备份银行卡', last4: '5555' })
  await addNode(page, { kind: 'account', name: '备份账户' })
  await openNode(page, '备份账户')
  await addRelation(page, {
    relation: 'funding_source',
    direction: 'incoming',
    peer: '备份银行卡',
    criticality: 'required',
  })

  await openNav(page, '我')
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出 .depmap' }).click()
  const download = await downloadPromise
  const path = await download.path()
  expect(path).toBeTruthy()
  const { readFileSync } = await import('node:fs')
  const containerJson = readFileSync(path as string, 'utf8')
  const parsed = JSON.parse(containerJson) as Record<string, unknown>
  expect(parsed['format']).toBe('depmap')
  expect(parsed['formatVersion']).toBe(1)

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
  // 恢复后进入工作区（保留原 hash 路由，因此断言主区域而不是某个具体视图）
  await expect(page.locator('#main')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByLabel('本地密码')).toHaveCount(0)

  await openNav(page, '基础设施')
  await expect(page.getByTestId('infrastructure-view')).toContainText('备份银行卡')
  await openNode(page, '备份账户')
  await expect(page.getByTestId('node-detail')).toContainText('criticality: required')

  // 恢复后的 vault 可用同一口令重新解锁
  await lockFromRail(page)
  await unlock(page)
})

test('E2E-13 篡改本地容器：认证失败且旧 vault 不被破坏', async ({ page }) => {
  await createVault(page)
  await openNav(page, '基础设施')
  await addNode(page, { kind: 'account', name: '篡改测试账户' })
  await lockFromRail(page)

  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('pdig-web', 1)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const record = await new Promise<Record<string, unknown>>((resolve, reject) => {
      const tx = db.transaction('vault', 'readwrite')
      const store = tx.objectStore('vault')
      const getRequest = store.get('active')
      getRequest.onsuccess = () => {
        const value = getRequest.result as Record<string, unknown>
        const container = JSON.parse(String(value['containerJson'])) as Record<string, unknown>
        const cipher = atob(String(container['ciphertext']))
        const tampered = `A${cipher.slice(1)}`
        container['ciphertext'] = btoa(tampered)
        value['containerJson'] = JSON.stringify(container)
        store.put(value)
        tx.oncomplete = () => resolve(value)
        tx.onerror = () => reject(tx.error)
      }
      getRequest.onerror = () => reject(getRequest.error)
    })
    if (!record) throw new Error('vault record missing')
    db.close()
  })

  await page.getByLabel('本地密码').fill(PASSWORD)
  await page.getByRole('button', { name: '解锁' }).click()
  await expect(page.getByTestId('unlock-error')).toBeVisible()
  await expect(page.getByTestId('now-view')).toHaveCount(0)
})

test('E2E-14 多标签页单写者：第二个标签页被阻断', async ({ page, context }) => {
  await createVault(page)
  const second = await context.newPage()
  await second.goto('/')
  await expect(second.getByTestId('lease-blocked')).toBeVisible({ timeout: 30_000 })
  await expect(second.getByText('PDIG 已在另一个标签页中打开')).toBeVisible()
  await second.close()
})

/**
 * E2E-26 —— 遮蔽开启时，全站不得渲染原值（文本 / 属性 / `<option>`）。
 *
 * 覆盖的是「遮蔽 ≠ CSS blur」：DOM 里根本没有明文，屏幕阅读器、复制、打印、DevTools
 * 都拿不到；同时受控操作必须仍然可用或被明确门控（而不是静默坏掉）。
 */
const CANARIES = [
  'CANARY-锚点-alpha',
  'CANARY-卡-beta',
  'CANARY-银行-gamma',
  'CANARY-账户-delta',
  '+852 9000 1111',
]

async function expectNoCanary(page: Page, scope?: Locator): Promise<void> {
  const html = scope ? await scope.innerHTML() : await page.locator('body').innerHTML()
  for (const canary of CANARIES) expect(html).not.toContain(canary)
}

/** `<option>` 在未展开时不是“渲染文本”，innerText 可能为空 —— 用 textContent 读取。 */
async function optionTexts(locator: Locator): Promise<string[]> {
  return locator
    .locator('option')
    .evaluateAll((nodes) => nodes.map((node) => (node.textContent ?? '').trim()))
}

test('E2E-26 遮蔽：Select 选项 / 属性 / 每屏都不渲染原值，治理动作被门控', async ({ page }) => {
  await createVault(page)
  await openNav(page, '基础设施')
  await addNode(page, {
    kind: 'identity_anchor',
    name: CANARIES[0]!,
    subtype: 'phone',
    identifier: CANARIES[4]!,
  })
  await addNode(page, {
    kind: 'payment_instrument',
    name: CANARIES[1]!,
    issuer: CANARIES[2]!,
    last4: '4321',
  })
  await addNode(page, { kind: 'account', name: CANARIES[3]! })
  await openNode(page, CANARIES[3]!)
  await addRelation(page, {
    relation: 'funding_source',
    direction: 'incoming',
    peer: CANARIES[1]!,
    criticality: 'required',
  })
  await expect(page.getByTestId('node-detail')).toContainText(CANARIES[1]!)

  // 开启遮蔽
  await openNav(page, '我')
  await page.getByLabel('隐私遮蔽（名称、机构、账号标签）').check()

  // ① 基础设施：列表、属性、DOM 全部无明文
  await openNav(page, '基础设施')
  await expect(page.getByTestId('infrastructure-view')).toContainText('••••••')
  await expectNoCanary(page)

  // ② 对象详情 + 关系对话框：<option> 不得泄漏对象名，确认动作被门控
  await page.locator('.table-row', { hasText: '••••••' }).first().click()
  await expect(page.getByTestId('node-detail')).toBeVisible()
  await expectNoCanary(page)
  await page.getByRole('button', { name: '添加关系' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  const peerOptions = await optionTexts(dialog.getByLabel('另一端对象', { exact: true }))
  expect(peerOptions.join('|')).not.toMatch(/CANARY/)
  expect(peerOptions.some((text) => text.includes('•••••• · #'))).toBe(true)
  await expectNoCanary(page, dialog)
  const confirmRelation = dialog.getByRole('button', { name: '确认这条关系' })
  await expect(confirmRelation).toBeDisabled()
  await expect(confirmRelation).toHaveAttribute('title', /遮蔽/)
  await expect(dialog.getByTestId('masked-governance-note')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // ③ 记录 / 现在 / 变更中心
  await openNav(page, '记录')
  await expect(page.getByTestId('records-view')).toBeVisible()
  await expectNoCanary(page)
  await openNav(page, '现在')
  await expect(page.getByTestId('now-view')).toBeVisible()
  await expectNoCanary(page)
  await openNav(page, '变更')
  await expect(page.getByTestId('change-view')).toBeVisible()
  await page
    .locator('.template-row', { hasText: '更换银行卡' })
    .getByRole('button', { name: '创建计划' })
    .click()
  const planDialog = page.getByRole('dialog')
  // 目标对象的候选来自异步 get_infrastructure：等它到达再断言，避免「读到空选项」的假阴性。
  await expect
    .poll(
      async () =>
        (await optionTexts(planDialog.getByLabel('2. 选择目标对象', { exact: true }))).some(
          (text) => text.includes('•••••• · #'),
        ),
      { timeout: 15_000 },
    )
    .toBe(true)
  const targetOptions = await optionTexts(planDialog.getByLabel('2. 选择目标对象', { exact: true }))
  expect(targetOptions.join('|')).not.toMatch(/CANARY/)
  await expectNoCanary(page, planDialog)
  await page.keyboard.press('Escape')

  // ④ 导入：来源/账户下拉与治理说明
  await page.goto('/#/import')
  await expect(page.getByTestId('import-view')).toBeVisible({ timeout: 30_000 })
  await expectNoCanary(page)
  await expect(page.getByTestId('masked-governance-note').first()).toBeVisible()
  const accountOptions = await optionTexts(page.getByLabel('账单归属账户', { exact: true }))
  expect(accountOptions.join('|')).not.toMatch(/CANARY/)
  expect(accountOptions.some((text) => text.includes('•••••• · #'))).toBe(true)

  // ⑤ 搜索：即使输入真实名字，结果仍是遮蔽占位
  await page.keyboard.press('Control+k')
  const overlay = page.getByRole('dialog', { name: '全局搜索' })
  await overlay.getByRole('textbox', { name: '搜索' }).fill('CANARY')
  await expect(page.getByTestId('search-masked')).toBeVisible()
  await expectNoCanary(page, overlay)

  // ⑤.5 身份治理对话框：遮蔽下写动作被门控（与「添加关系」一致），identifier 不泄漏
  await page.keyboard.press('Escape')
  await openNav(page, '基础设施')
  await page.locator('.table-row', { hasText: '身份锚点' }).first().click()
  await expect(page.getByTestId('node-detail')).toBeVisible()
  await page
    .getByTestId('identity-edit-entry')
    .getByRole('button', { name: '修正身份类型' })
    .click()
  const identityDialog = page.getByRole('dialog')
  await expect(identityDialog).toBeVisible()
  await expect(identityDialog.getByTestId('masked-governance-note')).toBeVisible()
  const saveSubtype = identityDialog.getByRole('button', { name: '保存' })
  await expect(saveSubtype).toBeDisabled()
  await expect(saveSubtype).toHaveAttribute('title', /遮蔽/)
  await expectNoCanary(page, identityDialog)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // ⑥ 解除遮蔽后同一批对象重新可见（证明差异只来自遮蔽，不是数据丢了）
  await page.keyboard.press('Escape')
  await openNav(page, '我')
  await page.getByLabel('隐私遮蔽（名称、机构、账号标签）').uncheck()
  await openNav(page, '基础设施')
  await expect(page.getByTestId('infrastructure-view')).toContainText(CANARIES[1]!)
})
