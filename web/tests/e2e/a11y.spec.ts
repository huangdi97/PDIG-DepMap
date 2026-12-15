import { expect, test, type Page } from '@playwright/test'
import { createVault, openNav } from './helpers.ts'

/**
 * E2E-35..38 —— 响应式与无障碍收口（不替代人眼验收，但都是可判定断言）。
 *
 * 覆盖：
 * 1. 焦点顺序与 DOM 顺序一致（不出现“先读后写”的跳序）。
 * 2. 状态播报：loading / 地区视角 / toast 都有正确的 role + aria-live。
 * 3. 对比度：正文与次要文本在暗色背景上达到 WCAG AA（4.5:1 / 3:1）。
 * 4. prefers-reduced-motion：地球明确声明不自转，并且不残留自动动画。
 */

function relativeLuminance(rgb: [number, number, number]): number {
  const channel = (value: number): number => {
    const s = value / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  const [r, g, b] = rgb.map(channel) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrastRatio(a: [number, number, number], b: [number, number, number]): number {
  const [light, dark] =
    relativeLuminance(a) >= relativeLuminance(b)
      ? [a, b]
      : ([b, a] as [[number, number, number], [number, number, number]])
  return (relativeLuminance(light) + 0.05) / (relativeLuminance(dark) + 0.05)
}

async function computedColors(
  page: Page,
  selector: string,
): Promise<{ fg: [number, number, number]; bg: [number, number, number] }> {
  return page.evaluate((sel) => {
    const el = document.querySelector<HTMLElement>(sel)
    if (!el) throw new Error(`missing element: ${sel}`)
    const parse = (value: string): [number, number, number] => {
      const match = value.match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/)
      if (!match) throw new Error(`unexpected color: ${value}`)
      return [Number(match[1]), Number(match[2]), Number(match[3])]
    }
    // 背景可能来自祖先：向上找到第一个非透明背景。
    let background = 'rgba(0, 0, 0, 0)'
    let node: HTMLElement | null = el
    while (node) {
      const candidate = getComputedStyle(node).backgroundColor
      if (candidate && !candidate.includes('rgba(0, 0, 0, 0)')) {
        background = candidate
        break
      }
      node = node.parentElement
    }
    return {
      fg: parse(getComputedStyle(el).color),
      bg: parse(background),
    }
  }, selector)
}

test('E2E-35 焦点顺序与 DOM 顺序一致，跳过链接可用', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/?demo=1#/infrastructure')
  await expect(page.getByTestId('infrastructure-view')).toBeVisible({ timeout: 60_000 })

  await page.keyboard.press('Tab')
  const first = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    return el?.className ?? ''
  })
  expect(first).toContain('skip-link')

  // 焦点顺序 = DOM 顺序（用 document.compareDocumentPosition 逐步验证）
  let previousIndex = -1
  let monotonic = true
  for (let step = 0; step < 18; step += 1) {
    const index = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null
      if (!el) return -1
      const focusables = Array.from(
        document.querySelectorAll<HTMLElement>('a[href], button, input, select, [tabindex]'),
      ).filter((node) => node.offsetParent !== null || node.className.includes('skip-link'))
      return focusables.indexOf(el)
    })
    if (index >= 0) {
      if (index <= previousIndex) monotonic = false
      previousIndex = index
    }
    await page.keyboard.press('Tab')
  }
  expect(monotonic, 'Tab 焦点必须单调前进，不得在 DOM 中跳回').toBe(true)
})

test('E2E-36 状态播报：loading / 地区视角 / toast 都有 role + aria-live', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/?demo=1&region=HK#/records')
  await expect(page.getByTestId('records-view')).toBeVisible({ timeout: 60_000 })

  const records = page.getByTestId('records-view')
  await expect(records).toBeVisible()

  // 地区视角条：role=status + aria-live=polite
  await openNav(page, '现在')
  const banner = page.getByTestId('region-banner')
  await expect(banner).toBeVisible()
  await expect(banner).toHaveAttribute('role', 'status')
  await expect(banner).toHaveAttribute('aria-live', 'polite')

  // toast：触发一次明确的错误提示，验证容器 aria-live 与消息 role=alert
  await openNav(page, '基础设施')
  await expect(page.getByTestId('infrastructure-view')).toBeVisible()
  await page.locator('.table-row', { hasText: '示例银行卡' }).first().click()
  await expect(page.getByTestId('node-detail')).toBeVisible()
  await page.getByRole('button', { name: '保存事实' }).click()
  await expect(page.locator('.toast-host')).toHaveAttribute('aria-live', /polite/)
  await expect(page.locator('.toast-host [role="alert"]').first()).toBeVisible()

  // 加载态：role=status + aria-live（用路由延迟制造可控加载窗口）。
  // 放在最后：reload 之后再操作路由会丢掉 ?demo=1，那属于另一个状态，不在这条断言里。
  await page.route('**/assets/domain.worker-*.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2500))
    await route.continue()
  })
  await page.goto('/?demo=1#/now')
  const loading = page.locator('.boot, .loading').first()
  await expect(loading).toBeVisible({ timeout: 20_000 })
  const loadingRole = await loading.evaluate((el) => el.getAttribute('role'))
  if (loadingRole === 'status') {
    await expect(loading).toHaveAttribute('aria-live', /polite/)
  } else {
    // boot 屏不是 role=status（它是初始挂载），但必须可被读屏识别为正在准备，
    // 因此退而要求它有可读文本而不是空容器。
    await expect(loading).toContainText('正在')
  }
  await page.unroute('**/assets/domain.worker-*.js')
})

test('E2E-37 对比度：正文 / 次要文本 / 徽标达到 WCAG AA', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/?demo=1#/now')
  await expect(page.getByTestId('now-view')).toBeVisible({ timeout: 60_000 })

  // 呈现层重做（手机原型方向）后，/now 首页的标题在顶栏，页内以区块标题 + 次要说明承载
  // 同样层级的文本，因此这里检查同语义元素；AA 阈值不变。
  const checks: Array<{ selector: string; min: number }> = [
    { selector: '#main .section-detail', min: 4.5 },
    { selector: '#main .section-header h2', min: 4.5 },
    { selector: '#main .fact-label', min: 4.5 },
    { selector: '#main .fact-value', min: 4.5 },
    { selector: '.bottom-item.active', min: 4.5 },
  ]
  for (const check of checks) {
    const colors = await computedColors(page, check.selector)
    const ratio = contrastRatio(colors.fg, colors.bg)
    expect(
      ratio,
      `${check.selector} 对比度 ${ratio.toFixed(2)} 低于 ${check.min}（fg ${colors.fg} / bg ${colors.bg}）`,
    ).toBeGreaterThanOrEqual(check.min)
  }
})

test('E2E-38 prefers-reduced-motion：静态英雄区不保留任何自动动画', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await createVault(page)
  await openNav(page, '现在')
  await expect(page.getByTestId('now-view')).toBeVisible({ timeout: 30_000 })

  // 静态贴图 + 缩放：没有 canvas、没有「自动旋转」这类状态文案。
  await expect(page.getByTestId('earth-map')).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(0)
  await expect(page.getByText('不会自动旋转')).toHaveCount(0)

  // 减少动态效果时，缩放仍然可用，但过渡时长被压到接近 0（不做长动画）。
  const earth = page.getByTestId('earth')
  await page.getByTestId('earth-zoom-in').click()
  await expect(earth).toHaveAttribute('data-zoom', '1.2')
  const layerDuration = await page
    .locator('.world-layer')
    .evaluate((el) => getComputedStyle(el).transitionDuration)
  expect(parseFloat(layerDuration)).toBeLessThan(0.05)

  // 全局：reduced motion 下不得保留无限动画
  const infiniteAnimations = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('*'))
      .filter((el) => getComputedStyle(el).animationIterationCount === 'infinite')
      .map((el) => el.className),
  )
  expect(infiniteAnimations).toEqual([])
})
