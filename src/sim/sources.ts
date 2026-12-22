import type { Excitation } from './model.ts'

/** 时域激励，同时用于信号预览。零占空比、零幅值和 t=0 的阶跃均保留。 */
export function getSourceValue(el: Excitation, t: number) {
  const { waveType = 'DC', value = 0, offset = 0, freq = 50, v1 = 0, v2 = 5 } = el
  if (waveType === 'DC') return value + offset
  if (waveType === 'STEP') return (t >= (el.stepTime ?? 0.001) ? value : 0) + offset
  const period = 1 / freq
  const phase = (t % period) / period
  if (waveType === 'AC') return value * Math.sin(2 * Math.PI * phase + (el.phase ?? 0) * Math.PI / 180) + offset
  if (waveType === 'SQUARE') return (phase < (el.duty ?? 50) / 100 ? value : -value) + offset
  if (waveType === 'TRIANGLE') return (Math.abs(phase - 0.5) * 4 - 1) * value + offset
  if (waveType === 'PULSE') {
    const { td = 0, tr = 1e-6, tf = 1e-6, pw = 0.001, per = 0.002 } = el
    if (t < td) return offset + v1
    const time = (t - td) % per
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
