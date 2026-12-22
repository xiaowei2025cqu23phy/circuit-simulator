export interface Point { x: number, y: number }

export const waves = ['DC', 'AC', 'STEP', 'SQUARE', 'TRIANGLE', 'PULSE', 'EXP'] as const
export type Wave = typeof waves[number]
export const pointTypes = ['ground', 'terminal', 'label'] as const
export const deviceTypes = [
  'voltage', 'current', 'resistor', 'capacitor', 'inductor', 'diode', 'switch', 'vcvs', 'vccs',
] as const
export type DeviceType = typeof deviceTypes[number]
export type ElementType = DeviceType | typeof pointTypes[number] | 'wire'
export type Pin = 'p1' | 'p2' | 'cp' | 'cn'
export const pins: Pin[] = ['p1', 'p2', 'cp', 'cn']

interface Shape {
  id: string
  name?: string
  p1: Point
  p2?: Point
  bend?: Point
  cp?: Point
  cn?: Point
}

export interface Excitation {
  value: number
  waveType?: Wave
  offset?: number
  freq?: number
  duty?: number
  phase?: number
  stepTime?: number
  v1?: number
  v2?: number
  td?: number
  tr?: number
  tf?: number
  pw?: number
  per?: number
  td1?: number
  td2?: number
  tau1?: number
  tau2?: number
}

export type Source = Shape & { type: 'voltage' | 'current', p2: Point } & Excitation
export type Controlled = Shape & {
  type: 'vcvs' | 'vccs'
  p2: Point
  cp: Point
  cn: Point
  value: number
}
export type Switch = Shape & { type: 'switch', p2: Point, state: boolean } & (
  | { control: 'manual' | 'time', timeOn: number, timeOff: number }
  | { control: 'pwm', freq: number, duty: number }
)
export type Device = Source | Controlled | Switch | (Shape & { p2: Point } & (
  | { type: 'resistor' | 'capacitor' | 'inductor', value: number }
  | { type: 'diode' }
))
export type Wire = Shape & { type: 'wire', p2: Point, value?: number }
export type Marker = Shape & ({ type: 'ground' | 'terminal', value?: null } | { type: 'label', value: string })
export type CircuitElement = Device | Wire | Marker
export type Properties = Partial<{
  name: string
  value: string | number
  control: Switch['control']
  state: boolean
  timeOn: number
  timeOff: number
} & Omit<Excitation, 'value'>>

export function isDevice(el: CircuitElement): el is Device {
  return el.type !== 'wire' && el.type !== 'ground' && el.type !== 'label' && el.type !== 'terminal'
}

export function isControlled(el: CircuitElement): el is Controlled {
  return el.type === 'vcvs' || el.type === 'vccs'
}

export function isSource(el: CircuitElement): el is Source {
  return el.type === 'voltage' || el.type === 'current'
}

export function pointsOf(el: CircuitElement): Point[] {
  return [el.p1, el.p2, el.cp, el.cn, el.bend].filter((p): p is Point => !!p)
}

export function wireSegments(el: Wire): [Point, Point][] {
  return el.bend ? [[el.p1, el.bend], [el.bend, el.p2]] : [[el.p1, el.p2]]
}

export const ptToStr = (p: Point) => `${Math.round(p.x)},${Math.round(p.y)}`
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

let sequence = 0
export function nextId() {
  return `e${Date.now().toString(36)}${(++sequence).toString(36)}`
}
