import type { CircuitElement, ElementType } from './model.ts'

const prefixes = ['f', 'p', 'n', 'µ', 'm', '', 'k', 'M', 'G', 'T']
export const units: Partial<Record<ElementType, string>> = {
  resistor: 'Ω', capacitor: 'F', inductor: 'H', voltage: 'V', current: 'A', vcvs: 'V/V', vccs: 'S',
}

export function format(value: number | null | undefined, unit = '', precision = 3) {
  if (value == null || !Number.isFinite(value)) return '—'
  const absolute = Math.abs(value)
  const suffix = unit ? ' ' + unit : ''
  if (absolute === 0) return '0' + suffix
  const power = Math.floor(Math.log10(Number(absolute.toPrecision(precision))) / 3)
  if (power < -5 || power > 4) return value.toExponential(precision - 1) + suffix
  const number = Number((value / (10 ** (power * 3))).toPrecision(precision))
  return `${number} ${prefixes[power + 5]}${unit}`.trim()
}

export function valueLabel(el: CircuitElement) {
  if (el.type === 'switch') {
    if (el.control === 'pwm') return `PWM ${el.duty}%`
    return el.control === 'time' ? '定时' : el.state ? '闭合' : '断开'
  }
  if (el.type === 'voltage' || el.type === 'current') {
    const wave = el.waveType ?? 'DC'
    const value = wave === 'PULSE' || wave === 'EXP' ? el.v2 : el.value
    const prefix = wave === 'AC' || wave === 'DC' ? wave + ' ' : ''
    return prefix + format(value, units[el.type])
  }
  if ('value' in el && typeof el.value === 'number') return format(el.value, units[el.type])
  return ''
}
