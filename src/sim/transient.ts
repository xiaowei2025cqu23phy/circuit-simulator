import { isDevice, type CircuitElement } from './model.ts'
import { createSystem, DEFAULT_DT, difference, solveSystem, type System } from './mna.ts'
import { createNetlist, type Connected } from './netlist.ts'

export const HISTORY_MAX = 250000
export interface Sample { t: number, v: number, i: number }
export type Engine = ReturnType<typeof compileCircuit>

export function compileCircuit(els: CircuitElement[], dt = DEFAULT_DT) {
  if (!Number.isFinite(dt) || dt <= 0) throw new Error('仿真步长必须为正数。')
  if (els.length === 0) throw new Error('画布为空，请先放置元件。')
  const net = createNetlist(els)
  const devices = new Map(net.validEls.map(el => [el.id, el]))
  return {
    ...createSystem(net, dt), devices, dt, t: 0, steps: 0,
    allEls: els.map(el => ({ ...el })),
    currentNodes: Object.create(null) as Record<string, number>,
    // 兼容 v1 直接通过 stepEngine(engine, id) 采样的调用方。
    history: [] as Sample[], lastMeasured: null as Sample | null, probeId: null as string | null,
  }
}

export function deviceVoltage(system: System, el: Connected) {
  return difference(system.x, el.n1, el.n2)
}

/** 电压源的示波器读数按向外供电为正，其他支路从 p1 至 p2 为正。 */
export function readProbe(eng: Engine, id: string, out: Sample = { t: 0, v: 0, i: 0 }) {
  const el = eng.devices.get(id)
  out.t = Math.max(0, eng.steps - 1) * eng.dt
  if (el) {
    out.v = deviceVoltage(eng, el)
    out.i = (eng.currents[id] ?? 0) * (el.type === 'voltage' || el.type === 'vcvs' ? -1 : 1)
  } else {
    const node = eng.probeNodes[id]
    out.v = node >= 0 ? eng.x[node] : 0
    out.i = 0
  }
  return out
}

/** 固定拓扑下的参数更新。源激励只改变右端项，不触发 LU 重建。 */
export function updateDevice(eng: Engine, next: CircuitElement) {
  const el = eng.devices.get(next.id)
  if (!el || !isDevice(next) || el.type !== next.type) return false
  const index = eng.allEls.findIndex(e => e.id === el.id)
  if (next.type === 'switch' && el.type === 'switch') {
    if (el.control !== next.control) return false
    if (next.control === 'manual' && next.state !== eng.switchStates[next.id]) {
      eng.switchStates[next.id] = next.state
      eng.needsMatrixRebuild = true
    }
  } else if ('value' in el && 'value' in next && next.type !== 'voltage' && next.type !== 'current') {
    if (el.value !== next.value) eng.needsMatrixRebuild = true
  }
  Object.assign(el, next)
  eng.allEls[index] = { ...next }
  return true
}

export function stepEngine(eng: Engine, probeId: string | null = null) {
  solveSystem(eng, eng.t)
  for (const [key, node] of eng.pointEntries) eng.currentNodes[key] = node < 0 ? 0 : eng.x[node]
  eng.t = ++eng.steps * eng.dt
  if (probeId !== eng.probeId) {
    eng.history.length = 0
    eng.lastMeasured = null
    eng.probeId = probeId
  }
  if (probeId) {
    eng.lastMeasured = readProbe(eng, probeId)
    eng.history.push(eng.lastMeasured)
    if (eng.history.length >= HISTORY_MAX + 1000) eng.history.splice(0, eng.history.length - HISTORY_MAX)
  }
}
