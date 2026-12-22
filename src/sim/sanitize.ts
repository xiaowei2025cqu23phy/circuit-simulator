import { clamp, nextId, waves, type CircuitElement, type Point } from './model.ts'

function num(value: unknown, fallback: number) {
  const n = typeof value === 'string' && value.trim() ? Number(value) : value
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback
}

function point(value: unknown): Point | undefined {
  if (!value || typeof value !== 'object') return
  const { x, y } = value as Record<string, unknown>
  if (typeof x === 'number' && Number.isFinite(x) && typeof y === 'number' && Number.isFinite(y)) {
    return { x: Math.round(x), y: Math.round(y) }
  }
}

/** 画布、旧工程与 JSON 共用一套参数默认值和边界。仅复制各类元件允许的字段。 */
export function sanitizeElement(value: unknown): CircuitElement | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  const { type } = raw
  const p1 = point(raw.p1)
  if (!p1) return null
  const base = {
    id: typeof raw.id === 'string' && raw.id ? raw.id : nextId(),
    name: typeof raw.name === 'string' ? raw.name : '',
    p1,
  }
  if (type === 'ground' || type === 'terminal') return { ...base, type, p2: p1, value: null }
  if (type === 'label') {
    const label = typeof raw.value === 'string' || typeof raw.value === 'number' ? String(raw.value) : 'NET'
    return { ...base, type, p2: p1, value: label }
  }
  const p2 = point(raw.p2)
  if (!p2 || (p1.x === p2.x && p1.y === p2.y)) return null
  const el = { ...base, p2 }
  switch (type) {
    case 'wire': {
      const bend = point(raw.bend)
      return bend ? { ...el, type, bend } : { ...el, type }
    }
    case 'resistor': return { ...el, type, value: clamp(num(raw.value, 1000), 1e-9, 1e12) }
    case 'capacitor': return { ...el, type, value: clamp(num(raw.value, 1e-6), 1e-15, 1e3) }
    case 'inductor': return { ...el, type, value: clamp(num(raw.value, 1e-3), 1e-12, 1e6) }
    case 'diode': return { ...el, type }
    case 'switch': {
      const settings = {
        ...el, state: raw.state !== false,
        timeOn: num(raw.timeOn, 0.01), timeOff: num(raw.timeOff, 0.02),
      }
      const pwm = {
        freq: clamp(num(raw.freq, 2000), 1e-3, 1e9),
        duty: clamp(num(raw.duty, 50), 0, 100),
      }
      if (raw.control === 'pwm') return { ...settings, type, control: 'pwm', ...pwm }
      // 保留切换控制方式前的 PWM 参数，不给旧工程的手动、定时开关增添字段。
      const retained = raw.freq !== undefined || raw.duty !== undefined ? pwm : {}
      return { ...settings, type, control: raw.control === 'time' ? 'time' : 'manual', ...retained }
    }
    case 'vcvs':
    case 'vccs': {
      const cp = point(raw.cp)
      const cn = point(raw.cn)
      if (!cp || !cn) return null
      return { ...el, type, cp, cn, value: num(raw.value, type === 'vcvs' ? 2 : 0.001) }
    }
    case 'voltage':
    case 'current':
      return {
        ...el, type, value: num(raw.value, type === 'voltage' ? 5 : 0.1),
        waveType: waves.find(w => w === raw.waveType) ?? 'DC',
        offset: num(raw.offset, 0),
        freq: clamp(num(raw.freq, 50), 1e-3, 1e9),
        duty: clamp(num(raw.duty, 50), 0, 100),
        phase: clamp(num(raw.phase, 0), -360, 360),
        stepTime: Math.max(num(raw.stepTime, 0.001), 0),
        v1: num(raw.v1, 0), v2: num(raw.v2, 5),
        td: num(raw.td, 0),
        tr: Math.max(num(raw.tr, 1e-6), 1e-12),
        tf: Math.max(num(raw.tf, 1e-6), 1e-12),
        pw: Math.max(num(raw.pw, 0.001), 1e-12),
        per: Math.max(num(raw.per, 0.002), 1e-12),
        td1: num(raw.td1, 0), td2: num(raw.td2, 1e-3),
        tau1: Math.max(num(raw.tau1, 1e-3), 1e-12),
        tau2: Math.max(num(raw.tau2, 1e-3), 1e-12),
      }
    default: return null
  }
}

export function sanitizeElements(input: unknown) {
  const list: unknown[] = Array.isArray(input) ? input : []
  const elements: CircuitElement[] = []
  const seen = new Set<string>()
  for (const raw of list) {
    const el = sanitizeElement(raw)
    if (!el) continue
    while (seen.has(el.id)) el.id = nextId()
    seen.add(el.id)
    elements.push(el)
  }
  return { elements, dropped: list.length - elements.length }
}
