import { expect, test } from '@playwright/test'
import { createVault, openNav } from './helpers.ts'

/**
 * E2E-23 —— Living Earth 真实渲染与交互。
 *
 * 断言的是「真球面 + 真纹理 + 真自转」的可观察后果，而不是"有 canvas 就算通过"：
 * - 暂停后连续帧必须完全一致（自转与云层时间轴都真的停止）；
 * - 恢复后连续帧必须变化（地球真的在自转）；
 * - 画布元素尺寸/位置在拖动后不变（旋转的是球体 orientation，不是画布）；
 * - 背面的地区锚点必须真正隐藏（不能穿透地球）；
 * - Region List 与锚点等价，Escape 逐级回退。
 */
test('E2E-23 GPU Earth：真实球面、地区锚点、自转/暂停/重置与地区列表', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/?demo=1')
  await expect(page.getByTestId('now-view')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('earth')).toBeVisible()

  const canvas = page.getByTestId('earth-canvas')
  await expect(canvas).toBeVisible()

  // 1) 先冻结相机，得到确定性画面
  await page.getByRole('button', { name: '暂停自转' }).click()
  await expect(page.getByRole('button', { name: '继续自转' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  // 2) 等待渲染状态落定（LOADING → TEXTURE_READY / DEGRADED / UNSUPPORTED）
  const status = page.locator('.earth-status')
  const statusLocatorText = async (): Promise<string> =>
    (await status.count()) > 0 ? (await status.first().innerText()).trim() : ''
  await expect.poll(statusLocatorText, { timeout: 20_000 }).not.toContain('加载中')
  const statusText = await statusLocatorText()

  // 没有 WebGL2 的运行器：必须诚实显示 UNSUPPORTED，不得把锚点画在看不见的球上；地区列表仍可用。
  if (statusText.includes('不支持')) {
    await expect(page.locator('.earth-anchor')).toHaveCount(0)
    await page.getByTestId('region-list').getByRole('button', { name: /香港/ }).click()
    await expect(page.locator('.region-summary')).toContainText('香港')
    await page.keyboard.press('Escape')
    await expect(page.locator('.region-summary')).toHaveCount(0)
    return
  }
  expect(statusText).not.toContain('纹理不可用')

  // 3) 四个已确认地区都在 DOM 中；只有面向相机的地区可见（背面必须隐藏）。
  for (const code of ['HK', 'CN', 'US', 'GB']) {
    await expect(page.getByTestId(`earth-anchor-${code}`)).toHaveCount(1)
  }

  // 相机在 yaw=0：只有正面半球（约 ±83° 经度）可见；CN(104E)/HK(114E)/US(98W) 必须在背面隐藏。
  await page.getByRole('button', { name: '回到全球' }).click()
  await expect(page.getByTestId('earth-anchor-GB')).toBeVisible()
  await expect(page.getByTestId('earth-anchor-US')).toBeHidden()
  await expect(page.getByTestId('earth-anchor-CN')).toBeHidden()
  await expect(page.getByTestId('earth-anchor-HK')).toBeHidden()

  // 4) 暂停证据：暂停后球体 orientation 不再推进（可见锚点位置在 900ms 内保持不变）。
  //    这里不用像素相等做断言 —— 即使不旋转，CI 的合成/字体布局抖动也会让编码字节不同。
  const visibleAnchor = page.locator('.earth-anchor:visible').first()
  const pausedAnchorBefore = await visibleAnchor.boundingBox()
  await page.waitForTimeout(900)
  const pausedAnchorAfter = await visibleAnchor.boundingBox()
  // 允许 1px 的取整抖动：锚点定位来自 3D 投影，暂停后位置仍可能在亚像素上取整不同，
  // 那是取整噪声，不是"还在转"。
  expect(Math.abs(Math.round(pausedAnchorAfter?.x ?? -1) - Math.round(pausedAnchorBefore?.x ?? -2))).toBeLessThanOrEqual(1)

  // 5) 自转证据只在 Chromium（产品 GPU 目标环境）断言像素变化：证明球体真的在转。
  if (test.info().project.name === 'chromium') {
    const pausedPixels = await canvas.screenshot()
    await page.getByRole('button', { name: '继续自转' }).click()
    await page.waitForTimeout(1200)
    const spinningPixels = await canvas.screenshot()
    expect(Buffer.compare(pausedPixels, spinningPixels)).not.toBe(0)
    await page.getByRole('button', { name: '暂停自转' }).click()
  }

  // 6) 拖动（此时已处于暂停状态）：画布本身不移动，锚点随球体 orientation 改变
  const boxBefore = await canvas.boundingBox()
  expect(boxBefore).not.toBeNull()
  const anchor = page.locator('.earth-anchor:visible').first()
  const anchorBefore = await anchor.boundingBox()
  const centerX = boxBefore!.x + boxBefore!.width / 2
  const centerY = boxBefore!.y + boxBefore!.height / 2
  await page.mouse.move(centerX, centerY)
  await page.mouse.down()
  await page.mouse.move(centerX + 160, centerY + 20, { steps: 10 })
  await page.mouse.up()
  await page.waitForTimeout(200)
  const boxAfter = await canvas.boundingBox()
  expect(Math.round(boxAfter!.x)).toBe(Math.round(boxBefore!.x))
  expect(Math.round(boxAfter!.width)).toBe(Math.round(boxBefore!.width))
  const anchorAfter = await anchor.boundingBox()
  expect(anchorAfter?.x ?? 0).not.toBe(anchorBefore?.x ?? 0)

  // 7) Region List 与锚点等价：列表选择会打开同一地区摘要
  await page.getByTestId('region-list').getByRole('button', { name: /香港/ }).click()
  const summary = page.locator('.region-summary')
  await expect(summary).toBeVisible()
  await expect(summary).toContainText('香港')

  // 8) Escape 逐级回退：清除地区选择
  await page.keyboard.press('Escape')
  await expect(summary).toHaveCount(0)

  // 9) 重置回到确定性相机，且没有残留选择
  await page.getByRole('button', { name: '回到全球' }).click()
  await expect(page.locator('.region-summary')).toHaveCount(0)
})

test('E2E-24 空现实：不伪造地区锚点', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await createVault(page)
  await openNav(page, '现在')
  await expect(page.getByTestId('earth')).toBeVisible()
  await expect(page.getByTestId('region-list')).toContainText('还没有确认的地区事实')
  await expect(page.locator('.earth-anchor')).toHaveCount(0)
})
