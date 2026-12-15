import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const browser = await chromium.launch({ executablePath: process.env.PDIG_CHROME || undefined })
const url = process.env.PDIG_URL || new URL('../dist/PDIG-Prototype.html', import.meta.url).href
const frames = new Map(),
  errors = []
try {
  const page = await browser.newPage({
    viewport: { width: 1060, height: 1110 },
    deviceScaleFactor: 1.5,
    locale: 'zh-CN',
  })
  page.setDefaultTimeout(6500)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200))
  })
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(String(r.status()) + ' ' + r.url().slice(0, 110))
  })
  if (url.startsWith('file:')) await page.context().setOffline(true)
  const txt = (name) => page.getByText(name, { exact: true }).first()
  const wait = () => page.waitForTimeout(330)
  const click = async (name) => {
    await txt(name).click()
    await wait()
  }
  const label = async (name) => {
    await page.getByLabel(name, { exact: true }).first().click()
    await wait()
  }
  const tab = async (name) => {
    await page.locator('nav').getByText(name, { exact: true }).click()
    await wait()
  }
  const frame = async (name) => {
    await page.mouse.move(0, 0)
    await wait()
    const screen = page.getByTestId('device-screen')
    assert.ok(await screen.locator('.pd-content').isVisible())
    assert.equal(await screen.evaluate((el) => el.scrollTop), 0, 'device chrome shifted')
    assert.equal(await page.getByTestId('keyboard-dock').getAttribute('data-visible'), 'false')
    assert.equal(
      await screen.evaluate((el) => el.scrollWidth > el.clientWidth + 1),
      false,
      'unexpected horizontal overflow',
    )
    assert.equal(
      await page.evaluate(() => [...document.images].filter((i) => !i.naturalWidth).length),
      0,
      'missing image',
    )
    frames.set(name, await page.getByTestId('phone-frame').screenshot())
    console.log('OK', name)
  }
  await page.goto(url, { waitUntil: 'networkidle' })
  await frame('现在')
  await click('银行卡')
  await click('招商银行')
  await frame('银行卡')
  await click('查关联')
  await frame('关系图')
  await click('网易云音乐')
  await txt('直接关联').waitFor({ state: 'attached' })
  await label('返回')
  await label('返回')
  await click('模拟注销')
  await click('查看影响')
  await frame('影响分析')
  const totals = await page.locator('.counter strong').allTextContents()
  assert.deepEqual(totals, ['2', '1', '1'])
  await click('生成处理清单')
  await frame('变更计划')
  await click('标记处理')
  await click('确认验证')
  await txt('已验证 1 / 6 项').waitFor({ state: 'attached' })
  await tab('基础设施')
  await click('订阅与费用')
  await frame('订阅与费用')
  await txt('48.00').waitFor({ state: 'attached' })
  await label('下个月')
  await txt('246.00').waitFor({ state: 'attached' })
  await tab('现在')
  await click('全部日程')
  await frame('日程')
  const download = page.waitForEvent('download')
  await click('导出日历')
  await click('下载示例日历')
  const ics = readFileSync(await (await download).path(), 'utf8')
  assert.match(ics, /BEGIN:VCALENDAR/)
  assert.doesNotMatch(ics, /招商|6289|3068|iCloud/)
  await tab('现在')
  await click('手机号')
  await click('中国移动香港')
  await frame('手机号')
  await click('换外观')
  await click('紫藤')
  await click('保存外观')
  await click('登记充值')
  await page.locator('.pd-form input').first().fill('25')
  await page.locator('.pd-form input').first().blur()
  await wait()
  await click('确认登记')
  await tab('记录')
  await click('充值与保号')
  assert.match(await page.locator('.pd-content').innerText(), /25/)
  await tab('我')
  await click('数据源与导入')
  await click('微信支付')
  await click('生成待核对建议')
  await click('确认关联')
  await tab('变更')
  await click('多项同时失效')
  await click('招行信用卡')
  await click('工行储蓄卡')
  await click('查看影响 · 2 项')
  assert.match(await page.locator('.pd-content').innerText(), /所有来源都被停用/)
  await tab('现在')
  await label('遮蔽信息')
  await click('银行卡')
  await txt('内容已遮蔽').waitFor()
  await click('显示信息')
  await click('调整顺序')
  await label('上移工商银行')
  await click('完成排序')
  assert.equal(await page.locator('.fullCard b').first().innerText(), '工商银行')
  await tab('现在')
  await click('手机号')
  await click('中国移动')
  await click('模拟变更')
  await click('变更后')
  assert.match(await page.locator('.pd-content').innerText(), /不会自动转移/)
  await tab('我')
  await click('备份与恢复')
  await click('创建示例快照')
  await wait()
  await click('备份与恢复')
  await click('预览恢复')
  await click('确认恢复示例')
  await wait()
  await tab('现在')
  await page.getByTestId('device-picker').click()
  await page.getByTestId('device-option-pixel-10').click()
  await wait()
  await frame('Pixel 10')
  await label('快速添加')
  await page.locator('.pd-form').getByText('服务', { exact: true }).click()
  await wait()
  await page.locator('.pd-form input').first().fill('阅读月刊')
  await page.locator('.pd-form input').first().blur()
  await wait()
  await click('保存服务')
  await txt('阅读月刊').waitFor()
  await click('移至回收站')
  await click('确认移除')
  await tab('我')
  await click('回收站')
  await click('恢复')
  await txt('回收站为空').waitFor()
  assert.deepEqual(errors, [])
  console.log('PASS', url.startsWith('file:') ? 'offline' : 'dev')
  const gallery = await browser.newPage({
    viewport: { width: 1392, height: 1016 },
    deviceScaleFactor: 1.25,
  })
  const makeBoard = async (keys, name) => {
    await gallery.setContent(
      '<style>*{margin:0}body{display:flex;justify-content:center;align-items:center;background:white;height:100vh;gap:19px}img{width:430px;object-fit:contain}</style>' +
        keys
          .map((k) => '<img src="data:image/png;base64,' + frames.get(k).toString('base64') + '">')
          .join(''),
    )
    await gallery.screenshot({ path: 'dist/' + name + '.png' })
  }
  await makeBoard(['现在', '银行卡', '影响分析'], 'PDIG-Preview')
  await makeBoard(['手机号', '关系图', '变更计划'], 'PDIG-Flows')
  await makeBoard(['日程', '订阅与费用', 'Pixel 10'], 'PDIG-Agenda')
} catch (e) {
  console.error(errors)
  console.error((await browser.contexts()[0].pages()[0].locator('body').innerText()).slice(-450))
  throw e
} finally {
  await browser.close()
}
