import type { Excitation } from '../sim/model.ts'
import { getSourceValue } from '../sim/sources.ts'

export function previewWave(el: Excitation) {
  let span = 2 / (el.freq ?? 50)
  let warning = ''
  switch (el.waveType ?? 'DC') {
    case 'DC': span = 0.002; break
    case 'STEP': span = Math.max((el.stepTime ?? 0.001) * 2.2, 1e-4); break
    case 'PULSE': {
      const period = el.per ?? 0.002
      span = Math.max(0, el.td ?? 0) + period * 2
      if ((el.tr ?? 1e-6) + (el.tf ?? 1e-6) + (el.pw ?? 0.001) > period) {
        warning = '上升、脉宽与下降时间之和大于周期，脉冲会被截断。'
      }
      break
    }
    case 'EXP':
      span = Math.max(0, el.td1 ?? 0, el.td2 ?? 0.001) + 6 * Math.max(el.tau1 ?? 0.001, el.tau2 ?? 0.001)
      break
  }

  const samples = Array.from({ length: 321 }, (_, i) => getSourceValue(el, i / 320 * span))
  const min = Math.min(...samples), max = Math.max(...samples)
  const low = Math.min(0, min), high = Math.max(0, max)
  const y = (v: number) => low === high ? 32 : 57 - (v - low) * 50 / (high - low)
  const path = samples.map((v, i) => `${i ? 'L' : 'M'}${i} ${y(v).toFixed(2)}`).join(' ')
  return { path, zero: y(0), pp: max - min, span, warning }
}
