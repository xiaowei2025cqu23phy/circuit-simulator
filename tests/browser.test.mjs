import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { PREDEFINED_CIRCUITS } from '../src/sim/presets.ts'

let server, browser, url
before(async () => {
  server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
  url = `http://127.0.0.1:${server.httpServer.address().port}/circuit-simulator/`
  const executable = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
  browser = await chromium.launch({ executablePath: executable, headless: true })
})
after(async () => {
  await browser?.close()
  await server?.close()
})

async function workbench(t, mobile = false, initial) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    deviceScaleFactor: mobile ? 2 : 1, locale: 'zh-CN', isMobile: mobile, hasTouch: mobile,
  })
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  if (initial) await page.addInitScript(data => localStorage.setItem('circuits_workspace', JSON.stringify(data)), initial)
  await page.goto(url)
  await page.locator('.schematic').waitFor()
  await page.waitForFunction(() => document.querySelector('canvas')?.width > 300)
  return page
}

const button = (p, name) => {
  const withDetails = ['工程管理', '设置通道 A', '设置通道 B'].includes(name)
  return p.getByRole('button', { name: withDetails ? new RegExp('^' + name) : name, exact: !withDetails })
}
const click = (p, name) => button(p, name).click()
const press = (p, key) => p.keyboard.press(key)

async function download(p, label) {
  const wait = p.waitForEvent('download')
  await click(p, label)
  const file = await wait
  const content = []
  for await (const chunk of await file.createReadStream()) content.push(chunk)
  return Buffer.concat(content).toString('utf8').replace(/^\uFEFF/, '')
}

async function exported(p) {
  await click(p, '工程管理')
  await click(p, '导出')
  const result = JSON.parse(await p.getByLabel('电路 JSON').inputValue())
  await click(p, '关闭弹窗')
  return result
}

async function drag(p, a, b) {
  await p.mouse.move(...a)
  await p.mouse.down()
  await p.mouse.move(...b, { steps: 5 })
  await p.mouse.up()
}

async function geometry(p) {
  const result = await p.evaluate(() => {
    const root = document.querySelector('dialog[open]') || document.body
    const controls = [...root.querySelectorAll('button,input,select,textarea')]
    const violations = controls.filter(el => {
      const r = el.getBoundingClientRect()
      return r.width && r.height && (r.width < 43.99 || r.height < 43.99)
    }).map(el => el.getAttribute('aria-label') || el.textContent || el.outerHTML)
    const rect = root.getBoundingClientRect()
    return {
      violations,
      outside: rect.x < 0 || rect.y < 0 || rect.right > innerWidth + 1 || rect.bottom > innerHeight + 1,
      overflow: document.documentElement.scrollWidth > innerWidth || root.scrollWidth > root.clientWidth,
      panels: [...root.querySelectorAll('main,aside,section,header,.modal-content,.sheet,.canvas-tools,.mobile-tools,.measure')]
        .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className),
    }
  })
  assert.deepEqual(result, { violations: [], outside: false, overflow: false, panels: [] })
}

test('桌面首屏、深浅主题、仿真启停、单步、探针、时基和 CSV', async t => {
  const p = await workbench(t)
  await geometry(p)
  assert.match(await p.locator('.measurements').innerText(), /100 Hz/)
  const csv = await download(p, '导出波形 CSV')
  assert.equal(csv.trim().split('\r\n').length, 4002)
  assert.match(csv, /A_VIN_V,B_VOUT_V/)
  await click(p, '切换为深色')
  await p.reload()
  await button(p, '切换为浅色').waitFor()
  await click(p, '切换为浅色')
  await p.getByLabel('时基', { exact: true }).selectOption('custom')
  await p.getByLabel('时间窗口 (ms)').fill('12.3')
  await p.getByLabel('纵轴缩放倍数').fill('1.7')
  await click(p, '应用量程')
  assert.equal(await p.getByLabel('Y 轴幅度').inputValue(), '1.7')
  assert.equal((await download(p, '导出波形 CSV')).trim().split('\r\n').length, 1232)
  await click(p, '运行仿真')
  await p.waitForFunction(() => parseFloat(document.querySelector('.sim-clock time').textContent) > 1)
  await click(p, '暂停')
  const time = p.locator('.sim-clock time')
  const paused = parseFloat(await time.textContent())
  await click(p, '单步')
  assert.ok(parseFloat(await time.textContent()) > paused)
  await click(p, '继续')
  await click(p, '暂停')
  await p.getByLabel('时基', { exact: true }).selectOption('0.5')
  await p.getByLabel('Y 轴幅度').selectOption('2')
  await click(p, '设置通道 B')
  await p.getByLabel('测量对象').selectOption('r1')
  await click(p, '电流 A')
  await click(p, '应用探针')
  const wave = await download(p, '导出波形 CSV')
  assert.equal(wave.trim().split('\r\n').length, 52)
  assert.match(wave, /A_VIN_V,B_R1_A/)
  await click(p, '停止仿真')
  assert.equal(await button(p, '导出波形 CSV').isDisabled(), true)
  await click(p, '折叠示波器')
  assert.equal(await p.locator('canvas').count(), 0)
  await click(p, '展开示波器')
  await p.locator('canvas').waitFor()
})

test('窄桌面和小屏幕保留绘图区，两侧面板在断点处切换为抽屉', async t => {
  const p = await workbench(t)
  for (const [width, height] of [[1024, 768], [960, 768], [959, 768], [675, 768], [375, 812], [320, 700]]) {
    await p.setViewportSize({ width, height })
    await p.waitForFunction(desktop => Boolean(document.querySelector('.workspace > .library')) === desktop, width >= 960)
    await geometry(p)
    assert.ok((await p.locator('canvas').boundingBox()).height >= 120, `${width}×${height} 的绘图区过矮`)
  }
})

test('真实指针绘制正交拐点，重连、移动、框选、旋转和剪贴板历史', async t => {
  const p = await workbench(t)
  await click(p, '工程管理')
  await click(p, '新建空白')
  await click(p, '确认清空画布')
  const r = await p.locator('.schematic').boundingBox()
  const xy = (x, y) => [r.x + r.width / 2 + x, r.y + r.height / 2 + y]
  await press(p, 'w')
  await drag(p, xy(-160, -120), xy(0, 0))
  const [first] = await exported(p)
  assert.deepEqual(first.bend, { x: 0, y: -120 })
  await press(p, 'q')
  await drag(p, xy(0, 0), xy(100, 60))
  const [moved] = await exported(p)
  assert.deepEqual(moved.p2, { x: 100, y: 60 })
  assert.deepEqual(moved.bend, { x: 100, y: -120 })
  await drag(p, xy(0, -120), xy(0, -80))
  assert.equal((await exported(p))[0].p1.y, -80)
  await press(p, 'Control+c')
  await press(p, 'Control+v')
  assert.equal((await exported(p)).length, 2)
  await drag(p, xy(-220, -160), xy(220, 200))
  await press(p, 'Shift+r')
  await press(p, 'Control+d')
  assert.equal((await exported(p)).length, 4)
  await press(p, 'Delete')
  assert.equal((await exported(p)).length, 2)
  await press(p, 'Control+z')
  assert.equal((await exported(p)).length, 4)
  await press(p, 'Control+y')
  assert.equal((await exported(p)).length, 2)
  await press(p, 'w')
  await p.mouse.move(...xy(160, 100))
  await p.mouse.down()
  await p.mouse.move(...xy(200, 160))
  await press(p, 'Escape')
  await p.mouse.up()
  assert.equal((await exported(p)).length, 2)
})

test('单击组内元件和切换探针后重选，仿真中布局快捷键与按钮保持一致', async t => {
  const p = await workbench(t)
  const resistor = p.locator('[data-element="r1"] .device-value')
  await press(p, 'Control+a')
  assert.equal(await p.locator('.element.selected').count(), 7)
  await resistor.click()
  assert.equal(await p.locator('.element.selected').count(), 1)
  assert.match(await button(p, '设置通道 A').innerText(), /R1/)
  await click(p, '设置通道 A')
  await p.getByLabel('测量对象').selectOption('c1')
  await click(p, '应用探针')
  assert.match(await button(p, '设置通道 A').innerText(), /C1/)
  await resistor.click()
  assert.match(await button(p, '设置通道 A').innerText(), /R1/)
  await press(p, 'Control+c')
  await click(p, '运行仿真')
  assert.ok(await button(p, '粘贴').isDisabled())
  await press(p, 'Control+v')
  await press(p, 'Delete')
  await click(p, '暂停')
  await press(p, 'Shift+r')
  await press(p, 'Control+d')
  assert.ok(await button(p, '继续').isVisible())
  assert.equal(await p.locator('.element').count(), 7)
  assert.ok(await button(p, '撤销').isDisabled())
  await click(p, '停止仿真')
  await p.getByLabel('仿真步长').selectOption('0.000001')
  await click(p, '单步')
  assert.equal(await p.locator('.sim-clock time').innerText(), '0.000 ms')
  assert.equal((await download(p, '导出波形 CSV')).trim().split('\r\n').length, 2)
  await click(p, '单步')
  assert.equal(await p.locator('.sim-clock time').innerText(), '0.001 ms')
})

test('搜索并放置两个四端受控源，修改跨导并拖动控制端', async t => {
  const p = await workbench(t)
  await press(p, '/')
  const search = p.getByLabel('搜索元件')
  await search.fill('VCVS')
  await press(p, 'Enter')
  const r = await p.locator('.schematic').boundingBox()
  await drag(p, [r.x + 200, r.y + 30], [r.x + 200, r.y + 200])
  const first = (await exported(p)).at(-1)
  assert.equal(first.type, 'vcvs')
  assert.ok(first.cp && first.cn)
  await press(p, 'q')
  const handle = p.locator('.selected .handle').nth(2)
  const b = await handle.boundingBox()
  await drag(p, [b.x + b.width / 2, b.y + b.height / 2], [b.x + 36, b.y + 60])
  assert.notDeepEqual((await exported(p)).at(-1).cp, first.cp)
  await click(p, '压控电流源')
  await p.mouse.click(r.x + r.width - 100, r.y + 45)
  const gm = p.getByLabel('跨导', { exact: false })
  await gm.fill('0.004')
  await gm.blur()
  const second = (await exported(p)).at(-1)
  assert.equal(second.type, 'vccs')
  assert.equal(second.value, 0.004)
})

test('波形按钮、相位与参数撤销，实时预览保持正确单位', async t => {
  const p = await workbench(t)
  for (const name of ['直流', '阶跃', '方波', '三角', '脉冲', '指数', '正弦']) {
    await click(p, name)
    assert.equal(await button(p, name).getAttribute('aria-pressed'), 'true')
    assert.ok(await p.getByRole('img', { name: '激励波形预览' }).isVisible())
  }
  const phase = p.getByLabel('初相位', { exact: false })
  await phase.fill('90')
  await phase.blur()
  assert.equal((await exported(p))[0].phase, 90)
  await press(p, 'Control+z')
  assert.equal((await exported(p))[0].phase, 0)
  await click(p, '电流源')
  const r = await p.locator('.schematic').boundingBox()
  await p.mouse.click(r.x + 120, r.y + 35)
  assert.match(await p.locator('.wave-preview').textContent(), /0 A/)
})

test('全部内置示例在生产页面预览和运行，四端源可编辑', async t => {
  const p = await workbench(t)
  for (const key of Object.keys(PREDEFINED_CIRCUITS)) {
    await click(p, '工程管理')
    await p.locator(`[data-preset="${key}"]`).click()
    await p.locator('.preview-badge').waitFor()
    assert.equal(await p.locator('.diagram [data-element]').count(), PREDEFINED_CIRCUITS[key].elements.length)
    await click(p, '运行仿真')
    await p.waitForFunction(() => parseFloat(document.querySelector('.sim-clock time').textContent) > 1)
    assert.equal(await p.locator('.canvas-error').count(), 0)
    await click(p, '停止仿真')
  }
})

test('直流分压器的工作点表格和 CSV 给出相同的电压、电流与功率方向', async t => {
  const p = await workbench(t)
  await click(p, '工程管理')
  await p.locator('[data-preset="divider"]').click()
  await click(p, '电路分析')
  const row = p.locator('.result-table tr').filter({ hasText: 'VOUT' })
  assert.equal(await row.locator('td').last().innerText(), '4 V')
  const source = p.locator('.result-table tr').filter({ hasText: 'VIN' }).last()
  assert.deepEqual(await source.locator('td').allInnerTexts(), ['12 V', '-4 mA', '-48 mW'])
  const lines = (await download(p, '导出 CSV')).split('\r\n')
  const [, , , volts, amps, watts] = lines.find(x => x.startsWith('voltage,VIN,')).split(',').map(Number)
  assert.equal(volts, 12)
  assert.ok(Math.abs(amps + 0.004) < 1e-10)
  assert.ok(Math.abs(watts + 0.048) < 1e-9)
})

test('分析线程提供直流表格、可调整的扫频与可读 CSV', async t => {
  const p = await workbench(t)
  await click(p, '电路分析')
  await p.locator('.result-table').first().waitFor()
  await geometry(p)
  const dc = await download(p, '导出 CSV')
  assert.match(dc, /节点,VOUT/)
  await click(p, '交流扫频')
  await p.locator('.bode').waitFor()
  await p.getByLabel('起始频率 (Hz)').fill('159.154943')
  await p.getByLabel('终止频率 (Hz)').fill('1591.54943')
  await click(p, '开始扫频')
  await p.locator('.bode').waitFor()
  const points = (await download(p, '导出 CSV')).trim().split('\r\n')
  assert.equal(points.length, 42)
  const [, , db, phase] = points[1].split(',').map(Number)
  assert.ok(Math.abs(db + 3.0103) < 1e-4)
  assert.ok(Math.abs(phase + 45) < 1e-4)
  await p.getByLabel('起始频率 (Hz)').fill('2000')
  await click(p, '开始扫频')
  await p.getByRole('alert').waitFor()
  await press(p, 'Escape')
  assert.equal(await p.locator('dialog[open]').count(), 0)
})

test('旧本地工程可加载、另存和删除，原数组可以文件或文本导入并撤销', async t => {
  const old = { name: '旧版整流', elements: PREDEFINED_CIRCUITS.rectifier.elements }
  const p = await workbench(t, false, { '1682000000000': old })
  await click(p, '工程管理')
  await click(p, '我的工程')
  await p.locator('.saved-row strong').getByText('旧版整流').click()
  const saved = await exported(p)
  assert.equal(saved.length, old.elements.length)
  await press(p, 'Control+s')
  await p.getByLabel('工程名称').fill('新版副本')
  await click(p, '保存到本地')
  await click(p, '工程管理')
  await click(p, '我的工程')
  assert.equal(await p.locator('.saved-row').count(), 2)
  await click(p, '删除工程 新版副本')
  await click(p, '确认删除本地工程')
  assert.equal(await p.locator('.saved-row').count(), 1)
  await click(p, '导出')
  assert.deepEqual(JSON.parse(await download(p, '下载 JSON')), saved)
  await click(p, '导入')
  const textarea = p.getByLabel('粘贴 JSON 元件数组')
  await textarea.fill('{}')
  await click(p, '确认导入')
  assert.match(await p.getByRole('alert').textContent(), /数组/)
  const raw = PREDEFINED_CIRCUITS.lowpass.elements
  await p.locator('input[type=file]').setInputFiles({
    name: '旧数组.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(raw)),
  })
  await p.waitForFunction(() => document.querySelector('textarea').value.includes('VIN'))
  await click(p, '确认导入')
  assert.equal((await exported(p)).length, raw.length)
  await press(p, 'Control+z')
  assert.deepEqual(await exported(p), saved)
  await click(p, '工程管理')
  await click(p, '导入')
  await textarea.fill(JSON.stringify([null, ...raw]))
  await click(p, '确认导入')
  assert.match(await p.getByRole('status').textContent(), /忽略 1 个/)
  assert.equal((await exported(p)).length, raw.length)
})

test('实时点击手动开关、节点标签开关以及缺地错误恢复', async t => {
  const p = await workbench(t)
  const els = PREDEFINED_CIRCUITS.freewheel.elements.map(el =>
    el.type === 'switch' ? { ...el, control: 'manual' } : el)
  await click(p, '工程管理')
  await click(p, '导入')
  await p.getByLabel('粘贴 JSON 元件数组').fill(JSON.stringify(els))
  await click(p, '确认导入')
  await click(p, '运行仿真')
  await p.locator('.voltage-labels text').first().waitFor()
  await click(p, '节点电压')
  assert.equal(await p.locator('.voltage-labels').count(), 0)
  const sw = p.locator('[data-element="sw1"] .device-value')
  assert.equal(await sw.textContent(), '闭合')
  await sw.click()
  assert.equal(await sw.textContent(), '断开')
  await click(p, '停止仿真')
  await click(p, '工程管理')
  await click(p, '导入')
  await p.getByLabel('粘贴 JSON 元件数组').fill(JSON.stringify(els.filter(el => el.type !== 'ground')))
  await click(p, '确认导入')
  await click(p, '运行仿真')
  assert.match(await p.getByRole('alert').textContent(), /接地/)
  await click(p, '撤销')
  await click(p, '运行仿真')
  await button(p, '暂停').waitFor()
})

test('触屏双指缩放撤销布线草稿，单指仍可拖拽布线并选择端子', async t => {
  const p = await workbench(t, true)
  const cdp = await p.context().newCDPSession(p)
  const diagram = p.locator('.diagram')
  const scale = () => diagram.evaluate(el => el.getCTM().a)
  const before = await scale()
  const touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map(([x, y], id) => ({ x, y, id })),
  })
  await p.locator('.mobile-tools [data-tool=wire]').tap()
  await touch('touchStart', [140, 210], [240, 210])
  await touch('touchMove', [110, 210], [270, 210])
  await touch('touchEnd')
  await p.waitForFunction(s => document.querySelector('.diagram').getCTM().a > s * 1.5, before)
  assert.equal(await p.locator('.element').count(), 7)
  await button(p, '适应画布').tap()
  await p.waitForFunction(s => Math.abs(document.querySelector('.diagram').getCTM().a - s) < 0.01, before)
  await touch('touchStart', [80, 140])
  await touch('touchMove', [210, 180])
  await touch('touchEnd')
  await p.locator('.element.selected .circuit-wire').waitFor()
  assert.equal(await p.locator('.element').count(), 8)
  await button(p, '撤销').tap()
  await p.locator('.mobile-tools [data-tool=select]').tap()
  await p.locator('[data-element="t1"] text').tap()
  assert.match(await button(p, '设置通道 A').innerText(), /VOUT/)
})

test('390×844 触控、HiDPI、抽屉、示波器、弹窗和横屏布局', async t => {
  const p = await workbench(t, true)
  await geometry(p)
  const canvas = p.locator('canvas')
  const size = await canvas.boundingBox()
  assert.ok(size.height >= 120 && size.width >= 380)
  assert.equal(await canvas.evaluate(el => el.width), size.width * 2)
  const tap = name => button(p, name).tap()
  await tap('折叠示波器')
  assert.equal(await canvas.count(), 0)
  await tap('展开示波器')
  await tap('打开元件库')
  await geometry(p)
  await tap('电感')
  const r = await p.locator('.schematic').boundingBox()
  await p.touchscreen.tap(r.x + 70, r.y + 45)
  assert.equal(await p.locator('[data-element]').count(), 8)
  await tap('打开属性面板')
  await geometry(p)
  assert.ok(await p.getByLabel('参数值', { exact: false }).isVisible())
  await tap('关闭弹窗')
  await tap('撤销')
  await tap('运行仿真')
  await tap('暂停')
  await tap('停止仿真')
  for (const name of ['工程管理', '打开属性面板', '更多选项', '设置通道 A', '电路分析']) {
    await tap(name)
    await geometry(p)
    if (name === '电路分析') {
      await tap('交流扫频')
      await p.locator('.bode').waitFor()
      await geometry(p)
    }
    await tap('关闭弹窗')
  }
  await p.setViewportSize({ width: 844, height: 390 })
  await p.waitForFunction(() => document.querySelector('.schematic').getBoundingClientRect().height > 190)
  await geometry(p)
  assert.ok((await canvas.boundingBox()).height > 120)
})
