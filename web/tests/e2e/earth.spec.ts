import { expect, test } from '@playwright/test'
import { createVault, openNav } from './helpers.ts'

/**
 * E2E-23 —— 静态世界英雄区（Android R17 浅色设计）。
 *
 * 这里断言的是「没有 GPU 也能诚实地说出现在有什么」：
 * - 页面里不存在 canvas / WebGL 渲染器，也没有「加载中 / 不支持 / 暂停自转」这类状态文案；
 * - 贴图是真实的静态资源（naturalWidth > 0），不是空图或透明占位；
 * - 地区胶囊只来自已确认 RegionFact，数量与地区列表同源，点位来自经纬度投影；
 * - 缩放 / 复位只改图片层的 CSS transform（data-zoom 可观测），不产生 3D 渲染；
 * - 点胶囊与点列表项打开同一个抽屉（等价入口）。
 */

test('E2E-23 静态世界英雄区：贴图 + 地区胶囊 + 缩放/复位 + 抽屉', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/?demo=1')
  await expect(page.getByTestId('now-view')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('earth')).toBeVisible()

  // 1) 彻底移除 GPU 路径：没有 canvas，也没有旧的渲染状态机文案。
  await expect(page.locator('canvas')).toHaveCount(0)
  await expect(page.locator('.earth-canvas')).toHaveCount(0)
  await expect(page.locator('.earth-status')).toHaveCount(0)
  for (const stale of ['加载中', '不支持 WebGL2', '暂停自转', '继续自转']) {
    await expect(page.getByText(stale)).toHaveCount(0)
  }

  // 2) 静态贴图真的加载出来了（空图 / 404 会让 naturalWidth = 0）。
  const map = page.getByTestId('earth-map')
  await expect(map).toBeVisible()
  await expect
    .poll(async () => map.evaluate((img) => (img as HTMLImageElement).naturalWidth), {
      timeout: 20_000,
    })
    .toBeGreaterThan(0)
  const mapBox = await map.boundingBox()
  expect(mapBox?.width ?? 0).toBeGreaterThan(200)
  // 球体图是正方形 1:1（烘焙视口取 90% 直径），不是等距圆柱的 2:1。
  expect(Math.round(((mapBox?.width ?? 0) / (mapBox?.height ?? 1)) * 10) / 10).toBe(1)

  // 3) 胶囊与地区列表同源：每个已确认地区一个胶囊，数字 = 该地区已确认对象数。
  for (const code of ['HK', 'CN', 'US', 'GB']) {
    await expect(page.getByTestId(`earth-anchor-${code}`)).toHaveCount(1)
  }
  // 胶囊只画在朝向相机的一面：背面地区隐藏，而不是贴在看不见的球上。
  await expect(page.getByTestId('earth-anchor-HK')).toBeVisible()
  await expect(page.getByTestId('earth-anchor-US')).toBeHidden()
  const listRows = page.locator('[data-testid="region-list"] [data-region]')
  await expect(page.locator('[data-testid="earth"] .world-pill')).toHaveCount(
    await listRows.count(),
  )
  await expect(page.getByTestId('earth-anchor-HK')).toContainText('2')
  await expect(page.getByTestId('earth-anchor-HK')).toHaveAttribute('data-region', 'HK')
  await expect(page.locator('[data-testid="region-list"] [data-region="HK"]')).toContainText(
    '2 个对象',
  )

  // 4) 缩放 / 复位只是 CSS transform：状态可观测，且不新增任何 canvas。
  const earth = page.getByTestId('earth')
  await expect(earth).toHaveAttribute('data-zoom', '1')
  await page.getByTestId('earth-zoom-in').click()
  await expect(earth).toHaveAttribute('data-zoom', '1.2')
  await expect(page.locator('canvas')).toHaveCount(0)
  await page.getByTestId('earth-zoom-out').click()
  await expect(earth).toHaveAttribute('data-zoom', '1')
  await page.getByTestId('earth-zoom-in').click()
  await expect(earth).toHaveAttribute('data-zoom', '1.2')
  await page.getByTestId('earth-reset').click()
  await expect(earth).toHaveAttribute('data-zoom', '1')

  // 5) 点胶囊 = 打开地区抽屉；列表项同时进入选中态（同一真源）。
  await page.getByTestId('earth-anchor-HK').click()
  const drawer = page.getByTestId('region-drawer')
  await expect(drawer).toBeVisible()
  await expect(drawer).toHaveAttribute('data-region', 'HK')
  await expect(page.getByTestId('region-drawer-count')).toHaveText('2')
  await expect(page.getByTestId('region-object')).toHaveCount(2)
  await expect(page.locator('[data-testid="region-list"] [data-region="HK"]')).toHaveAttribute(
    'aria-current',
    'true',
  )

  // 6) Escape 逐级回退：抽屉关掉，地区视角清空，胶囊回到未选中态。
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  await expect(page.getByTestId('earth-anchor-HK')).not.toHaveAttribute('aria-current', 'true')
  await expect(earth).toHaveAttribute('data-zoom', '1')
})

test('E2E-24 空现实：不伪造地区胶囊', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await createVault(page)
  await openNav(page, '现在')
  await expect(page.getByTestId('earth')).toBeVisible()
  await expect(page.getByTestId('region-list')).toContainText('还没有确认的地区事实')
  // 没有 RegionFact 就没有胶囊（也不会有“占位球”或渲染状态）。
  await expect(page.locator('.world-pill')).toHaveCount(0)
  await expect(page.locator('canvas')).toHaveCount(0)
})
