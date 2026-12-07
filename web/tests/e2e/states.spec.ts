import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'
import { addNode, createVault, openNav, openNode } from './helpers.ts'

/**
 * 逐状态视觉证据矩阵（E2E-39）。
 *
 * 这些截图是**本机证据**（Windows + 本机 Chrome），不是 CI 像素基线：
 * - CI 的像素基线只有 `visual.spec.ts`（Ubuntu + Noto CJK）才有比较意义；
 * - 这里是「状态确实存在且展示成什么样」的人工复核材料，入库 `artifacts/web-states/`。
 *
 * 状态：空 / 加载 / 降级 / 阻断 / 错误 + 地区视角 / 遮蔽 / 搜索。
 */
const HERE = dirname(fileURLToPath(import.meta.url))
const OUT = resolve(HERE, '../../../artifacts/web-states/local')

interface Shot {
  state: string
  file: string
  description: string
  evidence: string
}

const shots: Shot[] = []

async function capture(
  page: Page,
  name: string,
  description: string,
  evidence: string,
): Promise<void> {
  mkdirSync(OUT, { recursive: true })
  const file = `${name}.png`
  await page.screenshot({ path: resolve(OUT, file), fullPage: false })
  shots.push({ state: name, file, description, evidence })
}

test.afterAll(() => {
  mkdirSync(OUT, { recursive: true })
  const manifest = {
    schema: 'pdig.web.state-evidence.v1',
    scope: 'local-only (not a CI pixel baseline)',
    capturedAt: new Date().toISOString(),
    engine: 'chromium (PW_CHANNEL system Chrome on this host)',
    viewport: { width: 1440, height: 1000 },
    note: 'CI 视觉基线是 visual.spec.ts（Ubuntu + Noto CJK）；本目录只用于人工复核各状态，请不要当作回归基线。',
    shots,
  }
  writeFileSync(resolve(OUT, 'MANIFEST.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
})

test.describe.configure({ mode: 'serial' })

test('E2E-39 空状态：Now / Records / Import', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await createVault(page)
  await expect(page.getByTestId('now-view')).toBeVisible({ timeout: 60_000 })
  await capture(
    page,
    '01-empty-now',
    '新库的「现在」：空态与事实计数为 0',
    'no records ≠ nothing exists',
  )

  await openNav(page, '记录')
  await page.getByRole('tab', { name: /现实漂移/ }).click()
  await capture(page, '02-empty-records', '记录筛选到空类别：显式空态', '未记录 ≠ 不存在')

  await page.goto('/#/import')
  await expect(page.getByTestId('import-view')).toBeVisible({ timeout: 30_000 })
  await capture(
    page,
    '03-empty-import',
    '导入：审查动线与空提案',
    'session memory → fingerprint → proposal',
  )
})

test('E2E-39 加载状态：worker 被延迟时的引导屏', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.route('**/assets/domain.worker-*.js', async (route) => {
    await new Promise((done) => setTimeout(done, 4000))
    await route.continue()
  })
  await page.goto('/')
  await expect(page.locator('.boot, .loading').first()).toBeVisible({ timeout: 20_000 })
  await capture(
    page,
    '04-loading-boot',
    '本地引擎启动中的引导屏',
    'worker delayed via route interception',
  )
  await page.unroute('**/assets/domain.worker-*.js')
})

test('E2E-39 世界英雄区：静态贴图，没有 GPU 状态机', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/?demo=1#/now')
  await expect(page.getByTestId('now-view')).toBeVisible({ timeout: 60_000 })
  // 英雄区是静态贴图：没有 canvas、没有渲染状态文案（加载中 / 不支持 / 降级）。
  await expect(page.getByTestId('earth-map')).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(0)
  await expect(page.locator('.earth-status')).toHaveCount(0)
  // 背面地区的胶囊是 hidden 的（DOM 里存在但不可见），要断第一个"可见"的胶囊。
  await expect(page.locator('.world-pill:visible').first()).toBeVisible()
  await capture(
    page,
    '05-static-world-hero',
    '静态世界英雄区：贴图 + 地区胶囊 + 缩放控件',
    'no canvas / no WebGL / no status machine',
  )
})

test('E2E-39 阻断状态：第二个标签页被单写者阻断', async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await createVault(page)
  const second = await context.newPage()
  await second.setViewportSize({ width: 1440, height: 1000 })
  await second.goto('/')
  await expect(second.getByTestId('lease-blocked')).toBeVisible({ timeout: 30_000 })
  await capture(
    second,
    '06-blocked-second-tab',
    '单写者：第二个标签页只读阻断',
    'lease fence epoch',
  )
  await second.close()
})

test('E2E-39 错误状态：解锁口令错误', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await createVault(page)
  await openNav(page, '我')
  await page.getByRole('button', { name: '立即锁定' }).click()
  await expect(page.getByLabel('本地密码')).toBeVisible({ timeout: 30_000 })
  await page.getByLabel('本地密码').fill('wrong-password-123')
  await page.getByRole('button', { name: '解锁' }).click()
  await expect(page.getByTestId('unlock-error')).toBeVisible({ timeout: 30_000 })
  await capture(
    page,
    '07-unlock-error',
    '错误状态：认证失败的明确提示（不泄漏细节）',
    'fail closed',
  )
})

test('E2E-39 地区视角 / 遮蔽 / 搜索', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/?demo=1&region=HK#/now')
  await expect(page.getByTestId('region-banner')).toBeVisible({ timeout: 60_000 })
  await capture(
    page,
    '08-region-view',
    '地区视角：只收敛已确认对象',
    '?region=HK + banner + filtered list',
  )

  await page.goto('/?demo=1#/infrastructure')
  await expect(page.getByTestId('infrastructure-view')).toBeVisible({ timeout: 60_000 })
  await openNav(page, '我')
  await page.getByLabel('隐私遮蔽（名称、机构、账号标签）').check()
  await openNav(page, '基础设施')
  await expect(page.getByTestId('infrastructure-view')).toContainText('••••••')
  await capture(
    page,
    '09-privacy-masked',
    '隐私遮蔽：列表与属性都不渲染原值',
    'masked placeholders, no plaintext in DOM',
  )

  await page.keyboard.press('Control+k')
  const overlay = page.getByRole('dialog', { name: '全局搜索' })
  await overlay.getByRole('textbox', { name: '搜索' }).fill('示例')
  await expect(overlay.locator('.search-row').first()).toBeVisible({ timeout: 30_000 })
  await capture(
    page,
    '10-search-status',
    '搜索结果：来源 + 确认状态标注',
    'confirmed / projection / derived / evidence',
  )
})

test('E2E-39 维护资料编辑器与到期项', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await createVault(page)
  await openNav(page, '基础设施')
  await addNode(page, {
    kind: 'payment_instrument',
    name: '证据卡',
    issuer: '示例银行',
    last4: '0000',
  })
  await openNode(page, '证据卡')
  await expect(page.getByTestId('maintenance-panel')).toBeVisible()
  await capture(
    page,
    '11-maintenance-empty',
    '维护资料未记录：明确「未记录 ≠ 无需维护」',
    'no inferred due dates',
  )
})
