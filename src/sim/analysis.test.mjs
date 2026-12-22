import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PREDEFINED_CIRCUITS as presets } from './presets.ts'
import { analyzeDC, sweepAC } from './analysis.ts'
import { dcCSV, sweepCSV, csvLine } from '../io/csv.ts'

const ground = { x: 0, y: 80 }
const input = { x: 0, y: 0 }
const output = { x: 80, y: 0 }
const g = { id: 'g', type: 'ground', p1: ground }
const vin = { id: 'v', type: 'voltage', p1: input, p2: ground, value: 6 }
const r1 = { id: 'r1', type: 'resistor', p1: input, p2: output, value: 1000 }
const r2 = { id: 'r2', type: 'resistor', p1: output, p2: ground, value: 2000 }
const config = { input: 'v1', output: 't1', start: 1, end: 1e6, pointsPerDecade: 20 }
const close = (x, target, tol = 1e-8) => assert.ok(Math.abs(x - target) < tol, `${x} 应接近 ${target}`)
const branch = (dc, id) => dc.branches.find(e => e.id === id)

test('直流工作点满足分压关系与功率守恒，解算不修改画布', () => {
  const els = [g, vin, r1, r2]
  const input = structuredClone(els)
  const dc = analyzeDC(els)
  assert.deepEqual(els, input)
  close(branch(dc, 'r2').voltage, 4)
  close(branch(dc, 'v').current, -0.002)
  close(branch(dc, 'v').power, -0.012)
  close(dc.branches.reduce((sum, b) => sum + b.power, 0), 0)
})

test('分压教学电路在工作点输出 4 V，交流电压增益为三分之一', () => {
  const els = presets.divider.elements
  const dc = analyzeDC(els)
  close(dc.nodes.find(n => n.name === 'VOUT').voltage, 4)
  close(branch(dc, 'v1').power, -0.048)
  close(branch(dc, 'r1').current, 0.004)
  close(branch(dc, 'r1').power, 0.032)
  close(branch(dc, 'r2').power, 0.016)
  for (const p of sweepAC(els, config)) {
    close(p.magnitude, 1 / 3)
    close(p.phase, 0)
  }
})

test('直流工作点中电容开路，电感短路，周期源只保留偏置', () => {
  const bias = { ...vin, waveType: 'AC', offset: 2, phase: 90 }
  const open = analyzeDC([g, bias, r1, { ...r2, type: 'capacitor', value: 1e-6 }])
  close(branch(open, 'r2').voltage, 2)
  close(branch(open, 'r2').current, 0)
  const short = analyzeDC([g, bias, r1, { ...r2, type: 'inductor', value: 1e-3 }])
  close(branch(short, 'r2').voltage, 0)
  close(branch(short, 'r2').current, 0.002)
  assert.throws(() => analyzeDC([g, vin, { ...r1, type: 'capacitor' }]), /直流通路/)
})

test('交流小信号按工作点的二极管增量电阻线性化', () => {
  const diode = { id: 'd', type: 'diode', p1: output, p2: ground }
  const cfg = { ...config, input: 'v', output: 'd' }
  const forward = [g, vin, r1, diode]
  const reverse = [g, { ...vin, value: -6 }, r1, diode]
  assert.equal(branch(analyzeDC(forward), 'd').on, true)
  close(sweepAC(forward, cfg)[0].magnitude, 0.05 / 1000.05)
  close(sweepAC(reverse, cfg)[0].magnitude, 1e8 / (1e8 + 1000))
})

test('RC 低通截止点为 −3.01 dB、−45°，对数网格包含首尾频率', () => {
  const fc = 1 / (2 * Math.PI * 1000 * 1e-6)
  const sweep = sweepAC(presets.lowpass.elements, { ...config, start: fc / 10, end: fc * 10 })
  assert.equal(sweep.length, 41)
  assert.equal(sweep[0].frequency, fc / 10)
  assert.equal(sweep.at(-1).frequency, fc * 10)
  close(sweep[20].magnitude, Math.SQRT1_2)
  close(sweep[20].db, -3.01029995664)
  close(sweep[20].phase, -45, 1e-6)
})

test('RL 高通截止点与虚部符号正确，交流输入独立于瞬态波形幅相', () => {
  const inductance = 0.1
  const fc = r1.value / (2 * Math.PI * inductance)
  const els = [g, { ...vin, value: 0, waveType: 'AC', phase: -90 }, r1, { ...r2, type: 'inductor', value: inductance }]
  const point = sweepAC(els, { ...config, input: 'v', output: 'r2', start: fc })[0]
  close(point.magnitude, Math.SQRT1_2)
  close(point.phase, 45, 1e-6)
})

test('电流源扫频以 1 A 注入，输出为跨阻，其他独立源的小信号置零', () => {
  const current = { id: 'i', type: 'current', p1: ground, p2: output, value: 0.001 }
  const point = sweepAC([g, vin, r1, r2, current], { ...config, input: 'i', output: 'r2' })[0]
  close(point.magnitude, 2000 / 3, 1e-6)
  close(point.phase, 0)
})

test('1 pA 流过 1 TΩ 得到 1 V，直流和交流都没有隐含的对地分流', () => {
  const load = { ...r2, value: 1e12 }
  const current = { id: 'i', type: 'current', p1: ground, p2: output, value: 1e-12 }
  const els = [g, current, load]
  close(branch(analyzeDC(els), 'r2').voltage, 1, 1e-12)
  const [point] = sweepAC(els, { ...config, input: 'i', output: 'r2' })
  close(point.magnitude / 1e12, 1, 1e-12)
  close(point.db, 240)
})

test('自反馈跨导可单独提供直流通路，开路的独立控制跨导仍报告悬空', () => {
  const current = { id: 'i', type: 'current', p1: ground, p2: output, value: 0.001 }
  const gm = { id: 'gm', type: 'vccs', p1: output, p2: ground, cp: output, cn: ground, value: 0.002 }
  const els = [g, current, gm]
  close(branch(analyzeDC(els), 'gm').voltage, 0.5)
  const [point] = sweepAC(els, { ...config, input: 'i', output: 'gm' })
  close(point.magnitude, 500)
  assert.throws(() => analyzeDC([g, vin, { ...gm, cp: input }]), /悬空/)
})

test('短接的输入或输出对原支路无贡献，大信号不抵消高阻节点上的微弱激励', () => {
  const load = { ...r2, value: 1e12 }
  const current = { id: 'i', type: 'current', p1: ground, p2: output, value: 1e-12 }
  const short = { ...current, id: 'short', p1: output, value: 1e6 }
  const gm = { id: 'gm', type: 'vccs', p1: output, p2: ground, cp: output, cn: output, value: 1e6 }
  const dc = analyzeDC([g, load, current, short, gm])
  close(branch(dc, 'r2').voltage, 1, 1e-12)
  close(branch(dc, 'gm').current, 0)
})

test('受控电压和电流源的交流传输在整个频带上保持增益和相位', () => {
  for (const p of sweepAC(presets.voltageGain.elements, config)) {
    close(p.magnitude, 3)
    close(p.phase, 0)
  }
  for (const p of sweepAC(presets.transconductance.elements, config)) {
    close(p.magnitude, 2)
    close(Math.abs(p.phase), 180)
  }
})

test('扫频对无效端口、倒置区间与采样密度给出可操作提示，零传输不伪造相位', () => {
  const els = presets.lowpass.elements
  assert.throws(() => sweepAC(els, { ...config, start: config.end }), /频率/)
  assert.throws(() => sweepAC(els, { ...config, input: 'r1' }), /独立/)
  assert.throws(() => sweepAC(els, { ...config, output: 'absent' }), /输出/)
  assert.throws(() => sweepAC(els, { ...config, pointsPerDecade: 0 }), /采样/)
  const point = sweepAC(els, { ...config, output: 'g1' })[0]
  assert.equal(point.db, null)
  assert.equal(point.phase, null)
})

test('所有预置的工作点与扫频结果均可导出，不产生 NaN 或 Infinity', () => {
  for (const preset of Object.values(presets)) {
    const dc = analyzeDC(preset.elements)
    const sweep = sweepAC(preset.elements, config)
    const csv = sweepCSV(sweep, 'V')
    assert.equal(csv.trim().split('\r\n').length, 122)
    assert.doesNotMatch(csv + dcCSV(dc), /NaN|Infinity|undefined/)
  }
})

test('CSV 正确引用名称中的引号、换行和公式前缀，负数仍为数值', () => {
  assert.equal(csvLine(['a,"b"', '=2+3', -2, '换\n行']), '"a,""b""",\'=2+3,-2,"换\n行"\r\n')
})
