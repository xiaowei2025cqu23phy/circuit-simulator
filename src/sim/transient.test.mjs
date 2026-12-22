import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compileCircuit, stepEngine, readProbe, updateDevice } from './transient.ts'
import { getSourceValue } from './sources.ts'
import { sanitizeElements } from './sanitize.ts'
import { isPointOnSegment } from './netlist.ts'

const gnd = { x: 0, y: 80 }, cp = { x: 0, y: 0 }, cn = { x: 40, y: 0 }
const out = { x: 100, y: 0 }
const ground = { id: 'g', type: 'ground', p1: gnd }
const excitation = { id: 'v1', type: 'voltage', p1: cp, p2: gnd, value: 3 }
const reference = { id: 'v2', type: 'voltage', p1: cn, p2: gnd, value: 1 }
const load = { id: 'r', type: 'resistor', p1: out, p2: gnd, value: 1000 }
const dependent = (type, value) => ({ id: 'dep', type, cp, cn, p1: out, p2: gnd, value })
const circuit = source => [ground, excitation, reference, load, source]
const close = (x, expected, tol = 1e-8) => assert.ok(Math.abs(x - expected) < tol, `${x} 应接近 ${expected}`)

test('VCVS 浮动差分控制端，电压增益和负载电流正确，输入不取电流', () => {
  const eng = compileCircuit(circuit(dependent('vcvs', -3)))
  stepEngine(eng, 'dep')
  close(eng.lastMeasured.v, -6)
  close(eng.lastMeasured.i, -0.006)
  close(readProbe(eng, 'v1').i, 0)
  close(readProbe(eng, 'v2').i, 0)
  close(readProbe(eng, 'r').i, -0.006)
})

test('VCCS 的跨导、输出方向和实时参数修改', () => {
  const source = dependent('vccs', 0.002)
  const eng = compileCircuit(circuit(source))
  stepEngine(eng)
  close(readProbe(eng, 'r').v, -4)
  close(readProbe(eng, 'dep').i, 0.004)
  updateDevice(eng, { ...source, value: -0.003 })
  stepEngine(eng)
  close(readProbe(eng, 'r').v, 6)
  close(readProbe(eng, 'dep').i, -0.006)
})

test('受控源输出可浮动，控制端交换符号，经过拐点的导线可直接接到控制脚', () => {
  const source = { ...dependent('vcvs', 4), cp: cn, cn: { x: -20, y: -40 }, p2: cn }
  const eng = compileCircuit([...circuit(source), {
    id: 'wire', type: 'wire', p1: cp, bend: { x: 0, y: -40 }, p2: { x: -60, y: -40 },
  }])
  stepEngine(eng)
  close(readProbe(eng, 'r').v, -7)
  close(readProbe(eng, 'dep').v, -8)
})

test('VCCS 反馈能确定输出电位，反馈恰好抵消负载时检测奇异矩阵', () => {
  const current = { id: 'i', type: 'current', p1: gnd, p2: out, value: 0.003 }
  const gm = { ...dependent('vccs', 0.001), cp: out, cn: gnd }
  const eng = compileCircuit([ground, current, gm])
  stepEngine(eng)
  close(readProbe(eng, 'dep').v, 3)
  close(readProbe(eng, 'dep').i, 0.003)
  assert.throws(() => compileCircuit([ground, current, load, { ...gm, value: -0.001 }]), /非法|奇异/)
})

test('导入受控源保留四个引脚，缺少控制脚的记录丢弃，悬空输入有明确提示', () => {
  const source = dependent('vcvs', 0)
  const { elements, dropped } = sanitizeElements([source, { ...source, cp: null }])
  assert.equal(dropped, 1)
  assert.deepEqual(elements[0], { ...source, name: '' })
  assert.throws(() => compileCircuit([ground, load, source]), /悬空节点/)
})

test('开关通断引起重分解，闭合电阻及其探针电流采用相同的 10 mΩ 模型', () => {
  const sw = { type: 'switch', id: 'sw', state: true, control: 'manual', p1: cp, p2: out }
  const eng = compileCircuit([ground, sw, excitation, load])
  stepEngine(eng)
  const lu = eng.lu
  close(readProbe(eng, 'sw').i, 3 / 1000.01)
  assert.ok(updateDevice(eng, { ...sw, state: false }))
  stepEngine(eng)
  assert.notEqual(eng.lu, lu)
  close(readProbe(eng, 'sw').i, 3 / (1e8 + 1000))
})

test('连续时间步和激励变化复用 LU、右端向量和解缓冲，改阻值时重建', () => {
  const resistor = { ...load, p1: cp }
  const eng = compileCircuit([ground, excitation, resistor])
  const { lu, x, b } = eng
  assert.ok(!('A_inv' in eng))
  for (let step = 0; step < 100; step++) stepEngine(eng)
  updateDevice(eng, { ...excitation, value: 12 })
  stepEngine(eng)
  assert.equal(eng.lu, lu)
  assert.equal(eng.x, x)
  assert.equal(eng.b, b)
  close(readProbe(eng, 'r').i, 0.012)
  updateDevice(eng, { ...resistor, value: 500 })
  stepEngine(eng)
  assert.notEqual(eng.lu, lu)
  close(readProbe(eng, 'r').i, 0.024)
})

test('二极管通断变化在当前步重新求解，稳定时复用 LU', () => {
  const diode = { type: 'diode', id: 'd', p1: cp, p2: out }
  const eng = compileCircuit([ground, diode, excitation, load])
  const initial = eng.lu
  stepEngine(eng)
  assert.notEqual(initial, eng.lu)
  const on = eng.lu
  stepEngine(eng)
  assert.equal(on, eng.lu)
  updateDevice(eng, { ...excitation, value: -3 })
  stepEngine(eng)
  assert.notEqual(on, eng.lu)
  assert.equal(eng.switchStates.d, false)
  close(readProbe(eng, 'd').i, -3 / (1e8 + 1000))
})

test('切换单探针清除原通道历史，不混合不同信号', () => {
  const eng = compileCircuit(circuit(dependent('vcvs', 3)))
  stepEngine(eng, 'v1')
  stepEngine(eng, 'r')
  assert.equal(eng.history.length, 1)
  close(eng.history[0].v, 6)
  stepEngine(eng)
  assert.equal(eng.lastMeasured, null)
  assert.equal(eng.history.length, 0)
})

test('保留 0 秒阶跃、零占空比和零电平，不将合法的零替换成默认值', () => {
  assert.equal(getSourceValue({ waveType: 'STEP', value: 3, stepTime: 0 }, 0), 3)
  assert.equal(getSourceValue({ waveType: 'SQUARE', value: 3, duty: 0 }, 0), -3)
  assert.equal(getSourceValue({ waveType: 'PULSE', v1: -1, v2: 0 }, 0.0005), 0)
  assert.equal(getSourceValue({ waveType: 'EXP', v1: 0, v2: 0 }, 0.0005), 0)
})

test('点状线段不会短接所有节点，短路电源与非法步长会报错', () => {
  assert.equal(isPointOnSegment(cp, gnd, gnd), false)
  assert.throws(() => compileCircuit([ground, excitation, { ...excitation, type: 'wire', id: 'w' }]), /短路/)
  assert.throws(() => compileCircuit([ground, excitation], 0), /步长/)
})

test('导入数据中的特殊 ID 仅作为字符串键使用', () => {
  const eng = compileCircuit([ground, { ...excitation, id: '__proto__' }, { ...load, p1: cp, id: 'constructor' }])
  stepEngine(eng, '__proto__')
  close(eng.lastMeasured.i, 0.003)
  close(readProbe(eng, 'constructor').v, 3)
})

test('连续 500 周期的方波与脉冲在精确边界换相，边界前一个采样点不提前换相', () => {
  const square = { waveType: 'SQUARE', value: 3, freq: 100, duty: 50 }
  const pulse = { waveType: 'PULSE', v1: -1, v2: 4, tr: 1e-8, per: 0.002 }
  for (let k = 1; k <= 500; k++) {
    assert.equal(getSourceValue(square, k * 0.01), 3)
    assert.equal(getSourceValue(square, k * 0.01 - 1e-9), -3)
    assert.equal(getSourceValue(square, (k + 0.5) * 0.01), -3)
    assert.equal(getSourceValue(square, (k + 0.5) * 0.01 - 1e-9), 3)
    assert.equal(getSourceValue(pulse, k * 0.002), -1)
  }
})

test('定时开关闭合区间两端在步长舍入误差以内仍按闭区间处理', () => {
  const sw = { type: 'switch', id: 'sw', control: 'time', timeOn: 0.01499, timeOff: 0.015, p1: cp, p2: out }
  const eng = compileCircuit([ground, sw, excitation, load], 1e-5)
  for (let i = 0; i <= 1501; i++) {
    stepEngine(eng)
    assert.equal(eng.switchStates.sw, i === 1499 || i === 1500)
  }
})
