import { factorLU, solveLU, zeros } from './linear.ts'
import { isSource, type CircuitElement } from './model.ts'
import { checkConnectivity, createNetlist, type Netlist } from './netlist.ts'
import { buildMNA, createSystem, difference, initialStates, inject, solveSystem, stampAdmittance } from './mna.ts'

function operatingPoint(net: Netlist) {
  const system = createSystem(net, null)
  solveSystem(system, 0)
  return system
}

export type DCResult = ReturnType<typeof analyzeDC>

/** 直流解使用无源符号约定：电流 p1→p2，正功率表示吸收。 */
export function analyzeDC(elements: CircuitElement[]) {
  const net = createNetlist(elements)
  const { x, currents, switchStates } = operatingPoint(net)
  const nodes = net.nodePoints.map((point, i) => ({
    name: net.nodeNames[i], point, voltage: x[i],
  }))
  const branches = net.validEls.map(el => {
    const voltage = difference(x, el.n1, el.n2)
    const current = currents[el.id]
    return {
      id: el.id, type: el.type, name: el.name || el.id, voltage, current,
      power: voltage * current, on: switchStates[el.id],
    }
  })
  return { nodes, branches }
}

export interface SweepConfig {
  input: string
  output: string
  start: number
  end: number
  pointsPerDecade: number
}

export interface SweepPoint {
  frequency: number
  magnitude: number
  db: number | null
  phase: number | null
}

function frequencyGrid({ start, end, pointsPerDecade }: SweepConfig) {
  if (!(start >= 1e-6 && end > start && end <= 1e12)) {
    throw new Error('频率范围须在 1 µHz 至 1 THz 内，终点须大于起点。')
  }
  if (!(Number.isInteger(pointsPerDecade) && pointsPerDecade >= 1 && pointsPerDecade <= 100)) {
    throw new Error('每十倍频程采样点数应为 1 至 100 的整数。')
  }
  const ratio = end / start
  const steps = Math.max(1, Math.ceil(Math.log10(ratio) * pointsPerDecade))
  return Array.from({ length: steps + 1 }, (_, i) => i === steps ? end : start * ratio ** (i / steps))
}

/** M(jω)=A+jωB。将实部和虚部分块，使用与瞬态相同的实数 LU 求解器。 */
function frequencySystem(net: Netlist) {
  const { N, M, size, branchMap, validEls, branchEls } = net
  const initial = initialStates(net)
  const states = initial.diodes.length ? operatingPoint(net).switchStates : initial.switchStates
  const real = buildMNA(N, M, null, validEls, branchEls, states)
  const imag = zeros(size)
  for (const el of validEls) {
    if (el.type === 'capacitor') stampAdmittance(imag, el.n1, el.n2, el.n1, el.n2, el.value)
    if (el.type === 'inductor') imag[branchMap[el.id]][branchMap[el.id]] = -el.value
  }
  const a = zeros(2 * size)
  for (let i = 0; i < size; i++) {
    a[i].set(real[i])
    a[i + size].set(real[i], size)
  }
  return (omega: number) => {
    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size; j++) {
        a[i][j + size] = -omega * imag[i][j]
        a[i + size][j] = omega * imag[i][j]
      }
    }
    return a
  }
}

/** 独立激励固定为 1∠0°，其他独立源的小信号幅值为零。返回 V/V 或 V/A。 */
export function sweepAC(elements: CircuitElement[], config: SweepConfig): SweepPoint[] {
  const frequencies = frequencyGrid(config)
  const net = createNetlist(elements)
  checkConnectivity(net, false)
  const input = net.validEls.find(el => el.id === config.input)
  if (!input || !isSource(input)) throw new Error('请选择独立电压源或电流源。')
  const output = net.validEls.find(el => el.id === config.output)
  const n1 = output?.n1 ?? net.probeNodes[config.output]
  const n2 = output?.n2 ?? -1
  if (n1 === undefined) throw new Error('请选择有效的输出端。')

  const rhs = new Float64Array(2 * net.size)
  if (input.type === 'voltage') rhs[net.branchMap[input.id]] = 1
  else inject(rhs, input.n1, input.n2, -1)
  const matrix = frequencySystem(net)
  let previous: number | null = null
  return frequencies.map((frequency): SweepPoint => {
    const lu = factorLU(matrix(2 * Math.PI * frequency))
    if (!lu) throw new Error(`${frequency.toPrecision(4)} Hz 处矩阵奇异，请检查电路。`)
    const x = solveLU(lu, rhs)
    const re = difference(x, n1, n2)
    const im = difference(x.subarray(net.size), n1, n2)
    const magnitude = Math.hypot(re, im)
    if (!magnitude) {
      previous = null
      return { frequency, magnitude, db: null, phase: null }
    }
    let phase = Math.atan2(im, re) * 180 / Math.PI
    if (previous !== null) phase += 360 * Math.round((previous - phase) / 360)
    previous = phase
    return { frequency, magnitude, db: 20 * Math.log10(magnitude), phase }
  })
}
