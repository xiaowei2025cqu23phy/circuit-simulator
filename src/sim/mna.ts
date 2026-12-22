import { factorLU, solveLU, zeros } from './linear.ts'
import { checkConnectivity, type Connected, type Netlist } from './netlist.ts'
import { getSourceValue, reached } from './sources.ts'
import type { Source } from './model.ts'

export const DEFAULT_DT = 1e-5
const DIODE_DROP = 0.7
const DIODE_ON = 1 / 0.05
const SWITCH_ON = 1 / 0.01
type States = Record<string, boolean>
export type System = ReturnType<typeof createSystem>

export function switchConductance(type: 'diode' | 'switch', on: boolean) {
  if (!on) return 1e-8
  return type === 'diode' ? DIODE_ON : SWITCH_ON
}

export function stampAdmittance(
  a: Float64Array[], rowP: number, rowN: number, colP: number, colN: number, g: number,
) {
  // 同一网络的两端互相抵消。避免先加再减一个大数时抹去小电导。
  if (rowP === rowN || colP === colN) return
  if (rowP >= 0 && colP >= 0) a[rowP][colP] += g
  if (rowP >= 0 && colN >= 0) a[rowP][colN] -= g
  if (rowN >= 0 && colP >= 0) a[rowN][colP] -= g
  if (rowN >= 0 && colN >= 0) a[rowN][colN] += g
}

/** dt=null 生成直流或交流实部矩阵。受控源控制端只取样，不汲取电流。 */
export function buildMNA(
  N: number, M: number, dt: number | null,
  devices: Connected[], branches: Connected[], states: States,
) {
  const a = zeros(N + M)
  for (const el of devices) {
    const { n1, n2 } = el
    let g = 0
    switch (el.type) {
      case 'resistor': g = 1 / el.value; break
      case 'capacitor': if (dt !== null) g = el.value / dt; break
      case 'diode':
      case 'switch': g = switchConductance(el.type, states[el.id]); break
      case 'vccs':
        // I(p1 → p2) = gm · (Vcp - Vcn)
        stampAdmittance(a, n1, n2, el.positive, el.negative, el.value)
        break
    }
    if (g && n1 !== n2) stampAdmittance(a, n1, n2, n1, n2, g)
  }
  branches.forEach((el, i) => {
    const b = N + i
    stampAdmittance(a, el.n1, el.n2, b, -1, 1)
    stampAdmittance(a, b, -1, el.n1, el.n2, 1)
    if (el.type === 'inductor' && dt !== null) a[b][b] = -el.value / dt
    // Vp1 - Vp2 - A · (Vcp - Vcn) = 0
    if (el.type === 'vcvs') stampAdmittance(a, b, -1, el.positive, el.negative, -el.value)
  })
  return a
}

function decompose(net: Netlist, dt: number | null, states: States) {
  const lu = factorLU(buildMNA(net.N, net.M, dt, net.validEls, net.branchEls, states))
  if (!lu) throw new Error('电路矩阵奇异，请检查悬空输出、并联电压源、受控源反馈或理想电感回路。')
  return lu
}

export function initialStates(net: Netlist) {
  const switchStates: States = Object.create(null)
  const timed: Connected[] = [], diodes: Connected[] = []
  for (const el of net.validEls) {
    if (el.type === 'switch') {
      if (el.control === 'time') timed.push(el)
      switchStates[el.id] = el.control === 'time' ? el.timeOn <= 0 && el.timeOff >= 0 : el.state !== false
    }
    if (el.type === 'diode') {
      diodes.push(el)
      switchStates[el.id] = false
    }
  }
  return { switchStates, timed, diodes }
}

export function createSystem(net: Netlist, dt: number | null) {
  checkConnectivity(net, dt === null)
  const { switchStates, timed, diodes } = initialStates(net)
  return {
    ...net, dt, switchStates, timed, diodes, needsMatrixRebuild: false,
    lu: decompose(net, dt, switchStates),
    b: new Float64Array(net.size), x: new Float64Array(net.size),
    state: Object.create(null) as Record<string, number>,
    currents: Object.create(null) as Record<string, number>,
  }
}

/** 周期源工作点取直流偏置，其他源取 t=0 的激励。 */
export function dcValue(el: Source) {
  if (el.waveType === 'AC' || el.waveType === 'SQUARE' || el.waveType === 'TRIANGLE') {
    return el.offset ?? 0
  }
  return getSourceValue(el, 0)
}

export function difference(x: Float64Array, a: number, b: number) {
  return (a < 0 ? 0 : x[a]) - (b < 0 ? 0 : x[b])
}

export function inject(b: Float64Array, n1: number, n2: number, value: number) {
  if (n1 === n2) return
  if (n1 >= 0) b[n1] += value
  if (n2 >= 0) b[n2] -= value
}

function solveLinear(system: System, t: number) {
  const { b, dt, state, switchStates, branchMap } = system
  if (system.needsMatrixRebuild) {
    system.lu = decompose(system, dt, switchStates)
    system.needsMatrixRebuild = false
  }
  b.fill(0)
  for (const el of system.validEls) {
    const { id, n1, n2 } = el
    switch (el.type) {
      case 'capacitor':
        if (dt !== null) inject(b, n1, n2, el.value / dt * (state[id] ?? 0))
        break
      case 'inductor':
        if (dt !== null) b[branchMap[id]] = -el.value / dt * (state[id] ?? 0)
        break
      case 'voltage':
        b[branchMap[id]] = dt === null ? dcValue(el) : getSourceValue(el, t)
        break
      case 'current': {
        const current = dt === null ? dcValue(el) : getSourceValue(el, t)
        system.currents[id] = current
        inject(b, n1, n2, -current)
        break
      }
      case 'diode':
        if (switchStates[id]) inject(b, n1, n2, DIODE_DROP * DIODE_ON)
        break
    }
  }
  solveLU(system.lu, b, system.x)
}

function commitSolution({ validEls, x, dt, state, currents, branchMap, switchStates }: System) {
  for (const el of validEls) {
    const { id } = el
    const v = difference(x, el.n1, el.n2)
    switch (el.type) {
      case 'capacitor':
        currents[id] = dt === null ? 0 : (v - (state[id] ?? 0)) * el.value / dt
        state[id] = v
        break
      case 'inductor':
        currents[id] = state[id] = x[branchMap[id]]
        break
      case 'voltage':
      case 'vcvs': currents[id] = x[branchMap[id]]; break
      case 'vccs': currents[id] = el.value * difference(x, el.positive, el.negative); break
      case 'resistor': currents[id] = v / el.value; break
      case 'diode':
      case 'switch': {
        const on = switchStates[id]
        const drop = el.type === 'diode' && on ? DIODE_DROP : 0
        currents[id] = (v - drop) * switchConductance(el.type, on)
        break
      }
    }
    if (!Number.isFinite(currents[id])) throw new Error('支路电流溢出，请检查元件参数。')
  }
}

/** 只在本步收敛后更新 C、L 历史量，二极管迭代中的试算结果不写入历史。 */
export function solveSystem(system: System, t: number) {
  const { switchStates, x } = system
  for (const el of system.timed) {
    if (el.type !== 'switch') continue
    const on = reached(t, el.timeOn) && reached(el.timeOff, t)
    if (switchStates[el.id] !== on) {
      switchStates[el.id] = on
      system.needsMatrixRebuild = true
    }
  }
  for (let iteration = 0; iteration < 12; iteration++) {
    solveLinear(system, t)
    for (const el of system.diodes) {
      const v = difference(x, el.n1, el.n2)
      const on = switchStates[el.id]
      if (on ? (v - DIODE_DROP) * DIODE_ON < -1e-6 : v > DIODE_DROP) {
        switchStates[el.id] = !on
        system.needsMatrixRebuild = true
      }
    }
    if (!system.needsMatrixRebuild) {
      commitSolution(system)
      return
    }
  }
  throw new Error('二极管状态在 12 次迭代内未收敛，请检查电路或减小步长。')
}
