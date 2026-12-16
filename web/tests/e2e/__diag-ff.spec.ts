import { expect, test } from '@playwright/test'

/** 一次性诊断（firefox CI 专用）：430x932 下找出横向溢出的 .panel 与具体子元素。 */
test('diag: find horizontal overflow on / at 430', async ({ page }) => {
  await page.setViewportSize({ width: 430, height: 932 })
  await page.goto('/?demo=1#/')
  await expect(page.locator('#main')).toBeVisible({ timeout: 60_000 })
  await page.waitForTimeout(1_000)
  const report = await page.evaluate(() => {
    const out: string[] = []
    for (const panel of Array.from(document.querySelectorAll<HTMLElement>('.panel'))) {
      const pRect = panel.getBoundingClientRect()
      if (panel.scrollWidth <= panel.clientWidth + 2) continue
      out.push(
        `PANEL overflow: panel=${panel.className} scrollW=${panel.scrollWidth} clientW=${panel.clientWidth}`,
      )
      const walk = (el: HTMLElement, depth: number): void => {
        if (depth > 8) return
        for (const child of Array.from(el.children) as HTMLElement[]) {
          const r = child.getBoundingClientRect()
          if (r.right > pRect.right + 1 || r.width > pRect.width + 1) {
            out.push(
              `  child: <${child.tagName.toLowerCase()} class="${child.className}"> w=${Math.round(r.width)} right=${Math.round(r.right)} panelRight=${Math.round(pRect.right)} text="${(child.textContent ?? '').trim().slice(0, 24)}"`,
            )
          }
          walk(child, depth + 1)
        }
      }
      walk(panel, 0)
    }
    return out
  })
  console.log('DIAG-BEGIN')
  for (const line of report) console.log(line)
  console.log('DIAG-END')
  expect(report.length).toBeGreaterThanOrEqual(0)
})
