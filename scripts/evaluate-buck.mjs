// node scripts/evaluate-buck.mjs [步长/µs]。输出用 V、A、W、s，效率和时间占比为 0–1，duty 为百分数。
import { PREDEFINED_CIRCUITS } from '../src/sim/presets.ts'
import { sanitizeElements } from '../src/sim/sanitize.ts'
import { compileCircuit, readProbe, stepEngine } from '../src/sim/transient.ts'

const cycles = 120
const windowCycles = 20

function integerSteps(n) {
  if (!Number.isFinite(n) || Math.abs(n - Math.round(n)) > 1e-8) {
    throw new Error('请让每周期和导通时长包含整数步，负载阶跃对齐周期起点。')
  }
  return Math.round(n)
}

// 首个此后所有完整周期的平均电压均处于目标 ±2% 内的周期起点。
function settlingTime(means, target, period) {
  const first = means.findLastIndex(v => Math.abs(v - target) > 0.02 * target) + 1
  return first < means.length ? first * period : null
}

/** 与示例加载路径共用参数清洗、MNA 求解和示波器正方向。只对最后 20 个完整周期统计功率和纹波。 */
export function measureBuck(elements, dt = 1e-6) {
  const circuit = sanitizeElements(elements)
  if (circuit.dropped) throw new Error('预置中有无效元件。')
  const eng = compileCircuit(circuit.elements, dt)
  const pwm = eng.devices.get('sw1') ?? eng.devices.get('v1')
  const period = 1 / pwm.freq
  const count = integerSteps(period / dt)
  if (!count) throw new Error('步长大于开关周期。')
  integerSteps(count * pwm.duty / 100)
  const start = (cycles - windowCycles) * count
  const samples = windowCycles * count
  const step = eng.devices.get('i1')
  const eventCycle = step ? integerSteps(step.stepTime / period) : cycles
  if (step && (eventCycle <= 0 || eventCycle > cycles - windowCycles)) {
    throw new Error('负载阶跃前需有完整周期，阶跃后需留出稳态测量窗口。')
  }
  const means = Array(cycles).fill(0)
  const storage = eng.validEls.filter(el => el.type === 'inductor' || el.type === 'capacitor')
  const energy = () => storage.reduce((sum, el) => sum + el.value * eng.state[el.id] ** 2 / 2, 0)
  const previous = {}
  const power = id => {
    const { v, i } = readProbe(eng, id)
    return v * i
  }
  let vMin = Infinity, vMax = -Infinity, iMin = Infinity, iMax = -Infinity
  let midMin = Infinity, midMax = -Infinity, vSum = 0, iSum = 0
  let peak = -Infinity, stepMin = Infinity, stepMinTime = 0
  let pin = 0, pout = 0, switchLoss = 0, diodeLoss = 0, numericalLoss = 0
  let initialEnergy = 0, idle = 0, freewheel = 0
  for (let n = 0; n < cycles * count; n++) {
    if (n === start) {
      initialEnergy = energy()
      for (const el of storage) previous[el.id] = eng.state[el.id]
    }
    stepEngine(eng)
    const cycle = Math.floor(n / count)
    const { t, v } = readProbe(eng, 't1')
    means[cycle] += v / count
    if (cycle < eventCycle) peak = Math.max(peak, v)
    else if (v < stepMin) {
      stepMin = v
      stepMinTime = t
    }
    if (n < start) continue
    const i = eng.currents.l1
    vSum += v
    iSum += i
    vMin = Math.min(vMin, v)
    vMax = Math.max(vMax, v)
    iMin = Math.min(iMin, i)
    iMax = Math.max(iMax, i)
    midMin = Math.min(midMin, eng.state.c1)
    midMax = Math.max(midMax, eng.state.c1)
    pin += power('v1')
    pout += power('r1') + (step ? power('i1') : 0)
    if (pwm.type === 'switch') {
      switchLoss += power('sw1')
      diodeLoss += power('d1')
      if (eng.switchStates.d1) freewheel++
      else if (!eng.switchStates.sw1 && Math.abs(i) < 1e-6) idle++
    }
    // 后向欧拉的 v·i = 储能变化率 + L(Δi)²/(2dt) 或 C(Δv)²/(2dt)。
    for (const { id, value } of storage) {
      const x = eng.state[id]
      numericalLoss += value * (x - previous[id]) ** 2 / (2 * dt)
      previous[id] = x
    }
  }
  const vMean = vSum / samples
  const before = means.slice(0, eventCycle)
  const reference = before.slice(-10)
  const preMean = step ? reference.reduce((a, b) => a + b, 0) / reference.length : vMean
  return {
    vMean, vMin, vMax, vPp: vMax - vMin, midPp: midMax - midMin,
    iMean: iSum / samples, iMin, iMax, iPp: iMax - iMin,
    freewheel: freewheel / samples, idle: idle / samples,
    pin: pin / samples, pout: pout / samples, efficiency: pout / pin,
    switchLoss: switchLoss / samples, diodeLoss: diodeLoss / samples,
    conductionEfficiency: pout / (pout + switchLoss + diodeLoss),
    numericalLoss: numericalLoss / samples, storageRate: (energy() - initialEnergy) / (samples * dt),
    peak, settling: settlingTime(before, preMean, period),
    step: step && { preMean, stepMin, stepMinTime, recovery: settlingTime(means.slice(eventCycle), vMean, period) },
  }
}

// 只替换异步基准的负载，观察电感谷值和零电流区间在临界点两侧的变化。
export function sweepLoads(resistances, dt = 1e-6) {
  const { elements } = PREDEFINED_CIRCUITS.buckAsync
  return resistances.map(resistance => {
    const circuit = elements.map(el => el.id === 'r1' ? { ...el, value: resistance } : el)
    const { vMean, iMin, idle } = measureBuck(circuit, dt)
    return { resistance, vMean, iMin, idle }
  })
}

// 等输出比较。以 4.8 V 为目标，按导通压降估算占空比，再取最接近的整数导通步数。
export function matchOutput(dt = 1e-6) {
  const { elements } = PREDEFINED_CIRCUITS.buckAsync
  const target = 4.8
  const current = target / elements.find(el => el.id === 'r1').value
  const vin = elements.find(el => el.id === 'v1').value
  const periodSteps = integerSteps(1 / (elements.find(el => el.id === 'sw1').freq * dt))
  const ratio = (target + 0.7 + 0.05 * current) / (vin + 0.7 + (0.05 - 0.01) * current)
  const duty = 100 * Math.round(ratio * periodSteps) / periodSteps
  const circuit = elements.map(el => el.id === 'sw1' ? { ...el, duty } : el)
  return { duty, ...measureBuck(circuit, dt) }
}

if (import.meta.main) {
  const dt = Number(process.argv[2] ?? 1) * 1e-6
  const results = {}
  for (const [key, preset] of Object.entries(PREDEFINED_CIRCUITS)) {
    if (key.startsWith('buck')) results[key] = measureBuck(preset.elements, dt)
  }
  const loadSweep = sweepLoads([12, 12.45, 12.5, 13, 20], dt)
  const matched = matchOutput(dt)
  console.log(JSON.stringify({ dt, cycles, windowCycles, results, loadSweep, matched }, null, 2))
}
