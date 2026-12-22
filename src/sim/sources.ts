import type { Excitation, Switch } from './model.ts'

/** 只纠正处于浮点舍入误差内的边界，避免取模把整周期误判成前一周期末尾。 */
function cyclePhase(cycles: number, edge?: number) {
  const phase = cycles - Math.floor(cycles)
  const epsilon = Number.EPSILON * Math.max(1, Math.abs(cycles)) * 4
  if (phase <= epsilon || 1 - phase <= epsilon) return 0
  return edge !== undefined && Math.abs(phase - edge) <= epsilon ? edge : phase
}

export function reached(t: number, edge: number) {
  return t >= edge || edge - t <= 4 * Number.EPSILON * Math.max(Math.abs(t), Math.abs(edge))
}

/** 方波源和 PWM 开关共用半开区间 [kT, (k+D)T)，duty 的单位是 %。 */
function pwmHigh(t: number, freq: number, duty: number) {
  const edge = duty / 100
  return cyclePhase(t * freq, edge) < edge
}

export function switchOn(el: Switch, t: number) {
  if (el.control === 'pwm') return pwmHigh(t, el.freq, el.duty)
  if (el.control === 'time') return reached(t, el.timeOn) && reached(el.timeOff, t)
  return el.state !== false
}

/** 时域激励，同时用于信号预览。零占空比、零幅值和 t=0 的阶跃均保留。 */
export function getSourceValue(el: Excitation, t: number) {
  const { waveType = 'DC', value = 0, offset = 0, freq = 50, v1 = 0, v2 = 5 } = el
  if (waveType === 'DC') return value + offset
  if (waveType === 'STEP') return (reached(t, el.stepTime ?? 0.001) ? value : 0) + offset
  if (waveType === 'SQUARE') return (pwmHigh(t, freq, el.duty ?? 50) ? value : -value) + offset
  const phase = cyclePhase(t * freq)
  if (waveType === 'AC') return value * Math.sin(2 * Math.PI * phase + (el.phase ?? 0) * Math.PI / 180) + offset
  if (waveType === 'TRIANGLE') return (Math.abs(phase - 0.5) * 4 - 1) * value + offset
  if (waveType === 'PULSE') {
    const { td = 0, tr = 1e-6, tf = 1e-6, pw = 0.001, per = 0.002 } = el
    if (t < td) return offset + v1
    const time = cyclePhase((t - td) / per) * per
    if (time < tr) return offset + v1 + (v2 - v1) * (time / tr)
    if (time < tr + pw) return offset + v2
    if (time < tr + pw + tf) return offset + v2 - (v2 - v1) * ((time - tr - pw) / tf)
    return offset + v1
  }
  const { td1 = 0, tau1 = 1e-3, td2 = 1e-3, tau2 = 1e-3 } = el
  const rise = -Math.expm1(-Math.max(0, t - td1) / tau1)
  const fall = -Math.expm1(-Math.max(0, t - td2) / tau2)
  return offset + v1 + (v2 - v1) * (rise - fall)
}
