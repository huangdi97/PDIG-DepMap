import { expect, test, type Page } from '@playwright/test'

/**
 * E2E-25 —— Region Lens 深链 + 地区抽屉。
 *
 * 断言的是「地区视角只收敛已确认实体」的可观察后果：
 * - `?region=HK` 与 `#/…?region=HK` 都能打开地区视角，且选中态与地区列表一致；
 * - 列表项与地球锚点都打开同一个抽屉，抽屉里的对象数等于地区摘要的计数；
 * - 没有该地区数据的地区（ZZ）显式写「没有该地区的已确认对象」，不回退到未确认/其它地区数据；
 * - 「回到全球」清掉视角并且不再过滤。
 *
 * 地区展示名来自运行时 ICU（Chromium 与 WebKit 对 HK 的中文名不同），
 * 因此测试只在「同一运行时内」断言一致性（banner 标签 == 列表行标签），不写死文案。
 */
const DEMO_HK_OBJECTS = ['示例主号码', '示例银行卡']

const regionRow = (page: Page, code: string): ReturnType<Page['locator']> =>
  page.locator(`[data-testid="region-list"] [data-region="${code}"]`)

async function regionLabel(page: Page, code: string): Promise<string> {
  const row = regionRow(page, code)
  await expect(row).toHaveCount(1)
  return (await row.locator('span').first().innerText()).trim()
}

async function earthStatusText(page: Page): Promise<string> {
  const status = page.locator('.earth-status')
  await expect
    .poll(
      async () => ((await status.count()) > 0 ? (await status.first().innerText()).trim() : ''),
      {
        timeout: 20_000,
      },
    )
    .not.toContain('加载中')
  return (await status.count()) > 0 ? (await status.first().innerText()).trim() : ''
}

test('E2E-25a ?region= 深链：只过滤已确认对象，选中态与地区列表一致', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/?demo=1&region=HK')
  await expect(page.getByTestId('now-view')).toBeVisible({ timeout: 60_000 })

  await expect(page.getByTestId('region-banner')).toBeVisible()
  const hkLabel = await regionLabel(page, 'HK')
  await expect(page.getByTestId('region-banner-label')).toHaveText(hkLabel)
  await expect(page.getByTestId('region-banner-code')).toHaveText('HK')
  await expect(page.getByTestId('region-banner-count')).toHaveText('2')

  // 选中态与地区列表一致（同一地区，同一计数）。
  const hkRow = regionRow(page, 'HK')
  await expect(hkRow).toHaveAttribute('aria-current', 'true')
  await expect(hkRow).toContainText('2 个对象')

  // 集合被收敛到该地区：HK 的两个对象在，其它地区与未记录地区的对象不在。
  const scope = page.getByTestId('now-infrastructure')
  for (const name of DEMO_HK_OBJECTS) {
    await expect(scope.locator('.object-row', { hasText: name })).toHaveCount(1)
  }
  await expect(scope.locator('.object-row', { hasText: '示例视频服务' })).toHaveCount(0)
  await expect(scope.locator('.object-row', { hasText: '示例保号号码' })).toHaveCount(0)
  await expect(scope).not.toContainText('示例手机设备')

  // 同一真源：hash 里的 query 也应被识别（`#/now?region=HK`）。
  await page.goto('/?demo=1#/now?region=HK')
  await expect(page.getByTestId('region-banner-code')).toHaveText('HK')
  await expect(page.getByTestId('region-banner-count')).toHaveText('2')
})

test('E2E-25b 地区列表项打开抽屉：对象数等于列表数，按 kind 分组', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/?demo=1')
  await expect(page.getByTestId('now-view')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('earth')).toBeVisible()
  await earthStatusText(page)

  const hkLabel = await regionLabel(page, 'HK')
  await regionRow(page, 'HK').click()

  const drawer = page.getByTestId('region-drawer')
  await expect(drawer).toBeVisible()
  await expect(drawer).toHaveAttribute('data-region', 'HK')
  await expect(page.getByTestId('region-drawer-count')).toHaveText('2')
  await expect(drawer.getByTestId('region-object')).toHaveCount(2)
  // 抽屉标题用的就是同一个地区标签（同一真源）。
  await expect(drawer).toContainText(hkLabel)
  // 地区不是新事实：抽屉里只列已确认对象的展示词，不出现推断文案。
  await expect(drawer).toContainText('身份锚点')
  await expect(drawer).toContainText('支付工具')
  await expect(drawer).toContainText('未记录地区事实')

  // 抽屉打开时视角同步，列表项保持选中。
  await expect(regionRow(page, 'HK')).toHaveAttribute('aria-current', 'true')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('region-drawer')).toHaveCount(0)
})

test('E2E-25c 地球锚点同样打开抽屉（无 WebGL2 时锚点不存在，如实跳过）', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/?demo=1')
  await expect(page.getByTestId('now-view')).toBeVisible({ timeout: 60_000 })
  const statusText = await earthStatusText(page)
  test.skip(
    statusText.includes('不支持'),
    'This runner has no WebGL2: anchors are honestly absent (region list stays the accessible path)',
  )

  // 先飞到香港，让锚点真正面向相机（背面的锚点按设计隐藏）。
  await regionRow(page, 'HK').click()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('earth-anchor-HK')).toBeVisible({ timeout: 15_000 })
  // 地球在自转时锚点每帧都在移动，Playwright 的可操作性检查（要求元素稳定）会让 click
  // 一直等到测试超时。先暂停自转，锚点才静止可点。
  const pauseSpin = page.getByRole('button', { name: '暂停自转' })
  if ((await pauseSpin.count()) > 0) await pauseSpin.first().click()


  await page.getByTestId('earth-anchor-HK').click()
  await expect(page.getByTestId('region-drawer')).toBeVisible()
  await expect(page.getByTestId('region-drawer-count')).toHaveText('2')
  await expect(page.getByTestId('region-object')).toHaveCount(2)
  await expect(regionRow(page, 'HK')).toHaveAttribute('aria-current', 'true')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('region-drawer')).toHaveCount(0)
})

test('E2E-25d 没有该地区的已确认对象：显式空态，不回退到未确认/其它地区', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/?demo=1&region=ZZ')
  await expect(page.getByTestId('now-view')).toBeVisible({ timeout: 60_000 })
  // ZZ 不是任何已确认地区：标签退化为代码本身，计数为 0。
  await expect(page.getByTestId('region-banner-label')).toHaveText('ZZ')
  await expect(page.getByTestId('region-banner-code')).toHaveText('ZZ')
  await expect(page.getByTestId('region-banner-count')).toHaveText('0')

  const scope = page.getByTestId('now-infrastructure')
  await expect(scope).toContainText('没有该地区的已确认对象')
  await expect(scope.locator('.object-row')).toHaveCount(0)
  for (const name of [...DEMO_HK_OBJECTS, '示例视频服务', '示例云账户']) {
    await expect(scope).not.toContainText(name)
  }
  // 没有该地区就没有锚点（不伪造位置）。
  await expect(page.getByTestId('earth-anchor-ZZ')).toHaveCount(0)
})

test('E2E-25e Infrastructure 深链过滤 + 回到全球解除视角', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/?demo=1&region=HK#/infrastructure')
  await expect(page.getByTestId('infrastructure-view')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('region-banner-code')).toHaveText('HK')
  await expect(page.getByTestId('region-banner-label')).not.toHaveText('')
  await expect(page.getByTestId('region-banner-count')).toHaveText('2')

  const rows = page.locator('.table-row')
  await expect(rows).toHaveCount(2)
  await expect(page.locator('.table')).toContainText('示例主号码')
  await expect(page.locator('.table')).toContainText('示例银行卡')
  await expect(page.locator('.table')).not.toContainText('示例视频服务')
  // 芯片计数跟随地区视角。
  await expect(page.getByRole('tab', { name: /^全部/ })).toContainText('2')

  await page.getByTestId('region-banner').getByRole('button', { name: '回到全球' }).click()
  await expect(page.getByTestId('region-banner')).toHaveCount(0)
  await expect(page).not.toHaveURL(/region=/)
  await expect(rows).toHaveCount(9)

  // 同一空态语义也适用于基础设施集合。
  await page.goto('/?demo=1&region=ZZ#/infrastructure')
  await expect(page.getByTestId('infrastructure-view')).toContainText('没有该地区的已确认对象')
  await expect(page.locator('.table-row')).toHaveCount(0)
})
