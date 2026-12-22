import { before, test } from 'node:test'
import assert from 'node:assert/strict'
import { matchOutput, measureBuck, sweepLoads } from '../../scripts/evaluate-buck.mjs'
import { PREDEFINED_CIRCUITS as presets } from './presets.ts'
import { compileCircuit, readProbe, stepEngine } from './transient.ts'
import { pointsOf } from './model.ts'

// 独立于预置的设计指标，SI 基本单位。CCM 近似忽略一个周期内的电容电压变化。
const vin = 12, duty = 0.4, frequency = 2000, L = 2.2e-3, C = 220e-6, R = 4
const vf = 0.7, ron = 0.01, rd = 0.05
const keys = ['buckIdeal', 'buckAsync', 'buckDcm', 'buckTwoStage', 'buckLoadStep']
const results = {}
before(() => {
  for (const key of keys) results[key] = measureBuck(presets[key].elements)
})

function close(actual, expected, tolerance) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} 应在 ${expected} ± ${tolerance} 内`)
}

function checkCCM(m, { ideal = false, extraCurrent = 0, secondStage = false } = {}) {
  const r = ideal ? 0 : duty * ron + (1 - duty) * rd
  const v = (duty * vin - (ideal ? 0 : (1 - duty) * vf) - r * extraCurrent) / (1 + r / R)
  const i = v / R + extraCurrent
  const di = (vin - v - (ideal ? 0 : ron * i)) * duty / (frequency * L)
  close(m.vMean, v, 0.001)
  close(m.iMean, i, 0.001)
  close(m.iPp, di, 0.02 * di)
  if (!secondStage) close(m.vPp, di / (8 * frequency * C), 0.005)
  assert.ok(m.iMin > 0)
  assert.equal(m.idle, 0)
  if (!ideal) close(m.freewheel, 1 - duty, 1e-10)
}

test('Buck 预置均对齐 20 px 网格，探针跨接正确的开关节点与负载', () => {
  for (const key of keys) {
    const { elements } = presets[key]
    assert.equal(new Set(elements.map(el => el.id)).size, elements.length)
    for (const p of elements.flatMap(pointsOf)) {
      assert.equal(p.x % 20, 0)
      assert.equal(p.y % 20, 0)
    }
    const eng = compileCircuit(elements)
    assert.equal(eng.probeNodes.t1, eng.devices.get('r1').n1)
    assert.equal(eng.probeNodes.t2, eng.devices.get('l1').n1)
    assert.notEqual(eng.probeNodes.t1, eng.probeNodes.t2)
  }
})

test('理想同步 Buck 满足伏秒平衡、电荷平衡和三角电流纹波近似', () => {
  const m = results.buckIdeal
  checkCCM(m, { ideal: true })
  close(m.vMean, duty * vin, 1e-8)
  close(m.conductionEfficiency, 1, 1e-12)
  assert.ok(m.efficiency > 0.998 && m.efficiency < 1)
})

test('异步 Buck 的续流压降、导通损耗和输出纹波与 CCM 估算一致', () => {
  const m = results.buckAsync
  checkCCM(m)
  const meanSquare = m.iMean ** 2 + m.iPp ** 2 / 12
  close(m.switchLoss, duty * ron * meanSquare, 0.0001)
  close(m.diodeLoss, (1 - duty) * (vf * m.iMean + rd * meanSquare), 0.003)
  assert.ok(m.efficiency > 0.90 && m.efficiency < 0.91)
  assert.ok(results.buckIdeal.vMean - m.vMean > (1 - duty) * vf)
})

test('按导通损耗补偿占空比，异步 Buck 在相同负载下接近同步等效的 4.8 V', () => {
  const m = matchOutput()
  assert.equal(m.duty, 43.6)
  close(m.freewheel, 1 - m.duty / 100, 1e-9)
  close(m.vMean, results.buckIdeal.vMean, 0.003)
  close(m.pout, results.buckIdeal.pout, 0.01)
  assert.ok(m.pin > results.buckIdeal.pin + 0.5)
})

test('轻载 Buck 的 DCM 输出、电流峰值、纹波和空闲时间符合三段电流模型', () => {
  const m = results.buckDcm
  const load = 40
  const k = load * duty ** 2 * (vin + vf) / (2 * L * frequency)
  const v = (Math.sqrt((k + vf) ** 2 + 4 * k * vin) - k - vf) / 2
  const peak = (vin - v) * duty / (frequency * L)
  const d2 = duty * (vin - v) / (v + vf)
  const i = v / load
  close(m.vMean, v, 0.04)
  close(m.iMin, 0, 1e-6)
  close(m.iPp, peak, 0.005)
  close(m.iMean, m.vMean / load, 1e-7)
  close(m.vPp, i * (1 - i / peak) ** 2 / (frequency * C), 0.004)
  close(m.freewheel, d2, 0.005)
  close(m.idle, 1 - duty - d2, 0.005)
  assert.ok(m.vMean > duty * vin && m.vMean < vin)
  assert.ok(m.efficiency > 0.94 && m.efficiency < 0.96)
})

test('DCM 每周期先充磁、再续流、再断流，SW 由 12 V 转为负压后回到输出附近', () => {
  const eng = compileCircuit(presets.buckDcm.elements, 1e-6)
  for (let n = 0; n < 39500; n++) stepEngine(eng)
  let idle = 0
  for (let n = 0; n < 500; n++) {
    stepEngine(eng)
    const { sw1, d1 } = eng.switchStates
    const sw = readProbe(eng, 't2').v
    assert.equal(sw1, n < 200)
    if (sw1) {
      assert.equal(d1, false)
      close(sw, vin - ron * eng.currents.sw1, 1e-9)
    } else if (d1) {
      assert.equal(idle, 0)
      assert.ok(eng.currents.d1 > 0)
      close(sw, -vf - rd * eng.currents.d1, 1e-9)
    } else {
      idle++
      close(eng.currents.l1, 0, 1e-6)
      // 跨过电流零点的第一步仍有电感压降。
      if (idle > 1) close(sw, readProbe(eng, 't1').v, 0.001)
    }
  }
  assert.ok(idle >= 155 && idle <= 160)
})

test('仅调负载即可跨过 CCM / DCM 边界，轻载输出随电阻增大而升高', () => {
  const [ccm, dcm, light] = sweepLoads([12, 13, 20])
  assert.ok(ccm.iMin > 0.01 && ccm.idle === 0)
  assert.ok(dcm.idle > 0 && dcm.idle < 0.03)
  assert.ok(light.idle > 0.1 && light.idle < results.buckDcm.idle)
  assert.ok(ccm.vMean < dcm.vMean && dcm.vMean < light.vMean)
})

test('两级 Buck 保持直流输出，第二级的纹波衰减接近 2 kHz 下的传递函数幅值', () => {
  const m = results.buckTwoStage
  checkCCM(m, { secondStage: true })
  const w = 2 * Math.PI * frequency, l2 = 680e-6, c2 = 100e-6
  const gain = 1 / Math.hypot(1 - w ** 2 * l2 * c2, w * l2 / R)
  close(m.vPp / m.midPp, gain, 0.005)
  assert.ok(m.vPp < 0.12 * results.buckAsync.vPp)
  assert.ok(m.settling > results.buckAsync.settling)
})

test('负载阶跃 Buck 在 20 ms 增加 0.5 A，短暂跌落后恢复，功率包含额外负载', () => {
  const m = results.buckLoadStep
  checkCCM(m, { extraCurrent: 0.5 })
  close(m.step.preMean, results.buckAsync.vMean, 0.001)
  assert.ok(m.step.stepMinTime > 0.0205 && m.step.stepMinTime < 0.022)
  assert.ok(m.step.stepMin > 3.2 && m.step.stepMin < 3.5)
  assert.ok(m.step.recovery >= 0.003 && m.step.recovery <= 0.006)
  close(m.pout, m.vMean ** 2 / R + 0.5 * m.vMean, 0.002)
})

test('各 Buck 均从零储能启动并稳定，计入后向欧拉离散损耗后功率平衡', () => {
  for (const m of Object.values(results)) {
    assert.ok(m.settling > 0 && m.settling < 0.012)
    assert.ok(m.peak > m.vMean * 1.2 && m.peak < m.vMean * 1.35)
    assert.ok(m.pin > m.pout && m.pout > 0 && m.numericalLoss > 0)
    close(m.storageRate, 0, 1e-7)
    close(m.pin, m.pout + m.switchLoss + m.diodeLoss + m.numericalLoss + m.storageRate, 1e-8)
  }
})

test('减小步长时数值损耗下降，异步和轻载预置的平均电压及纹波收敛', () => {
  for (const key of ['buckAsync', 'buckDcm']) {
    const coarse = measureBuck(presets[key].elements, 1e-5)
    const fine = results[key]
    close(coarse.vMean, fine.vMean, 0.002)
    close(coarse.vPp, fine.vPp, 0.002)
    close(coarse.numericalLoss / fine.numericalLoss, 10, 0.2)
    assert.ok(fine.efficiency > coarse.efficiency)
  }
})

test('评估拒绝不能整步采样的开关沿及侵入稳态测量窗口的阶跃', () => {
  const { elements } = presets.buckLoadStep
  const edit = (id, patch) => elements.map(el => el.id === id ? { ...el, ...patch } : el)
  assert.throws(() => measureBuck(edit('sw1', { duty: 43.6 }), 1e-5), /整数步/)
  assert.throws(() => measureBuck(edit('i1', { stepTime: 0.0201 })), /周期起点/)
  assert.throws(() => measureBuck(edit('i1', { stepTime: 0.055 })), /稳态测量窗口/)
})
