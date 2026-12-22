import type { Sample } from '../sim/transient.ts'
import { csvLine } from '../io/csv.ts'

export type Signal = 'v' | 'i'
export type Channel = 0 | 1
export interface Probe { id: string, signal: Signal }
export type Probes = [Probe, Probe]
export interface WindowRange { start: number, end: number }

/** 时间由步序号 × dt 给出。两条记录共用时间轴，可独立更换测点。 */
export class Trace {
  readonly capacity: number
  readonly v: Float64Array
  readonly i: Float64Array
  start = 0
  end = 0

  constructor(dt: number) {
    this.capacity = Math.ceil(0.2 / dt) + 1
    this.v = new Float64Array(this.capacity)
    this.i = new Float64Array(this.capacity)
  }

  clear() {
    this.start = this.end = 0
  }

  append(index: number, value: Sample) {
    if (this.end !== index) this.start = index
    const slot = index % this.capacity
    this.v[slot] = value.v
    this.i[slot] = value.i
    this.end = index + 1
    this.start = Math.max(this.start, this.end - this.capacity)
  }

  value(signal: Signal, index: number) {
    if (index < this.start || index >= this.end) return null
    return this[signal][index % this.capacity]
  }
}

export function visibleRange(steps: number, dt: number, spanMs: number): WindowRange {
  const intervals = Math.max(1, Math.round(spanMs / (dt * 1000)))
  const end = Math.max(steps, intervals + 1)
  return { start: end - intervals - 1, end }
}

export type Measurements = NonNullable<ReturnType<typeof measure>>

/** 使用完整窗口测量。频率由带回差的中值上升沿估计，不足两个上升沿时留空。 */
export function measure(trace: Trace, signal: Signal, range: WindowRange, dt: number) {
  const begin = Math.max(range.start, trace.start)
  const end = Math.min(trace.end, range.end)
  const count = end - begin
  if (count <= 0) return null
  const values = trace[signal], size = trace.capacity
  let min = Infinity, max = -Infinity, sum = 0, square = 0
  for (let j = begin; j < end; j++) {
    const value = values[j % size]
    min = Math.min(min, value)
    max = Math.max(max, value)
    sum += value
    square += value * value
  }
  const pp = max - min
  const center = (min + max) / 2
  let frequency: number | null = null
  if (pp > Math.max(Math.abs(center) * 1e-10, 1e-15)) {
    const low = center - 0.05 * pp
    let first = 0, last = 0, crossings = 0
    let prev = values[begin % size]
    let armed = prev <= low
    for (let j = begin + 1; j < end; j++) {
      const value = values[j % size]
      if (value <= low) armed = true
      if (armed && prev < center && value >= center) {
        last = j - 1 + (center - prev) / (value - prev)
        if (!crossings) first = last
        crossings++
        armed = false
      }
      prev = value
    }
    if (crossings >= 2) frequency = (crossings - 1) / ((last - first) * dt)
  }
  const mean = sum / count
  return {
    count, min, max, pp, mean: Math.abs(mean) < pp * Number.EPSILON ? 0 : mean, rms: Math.sqrt(square / count),
    frequency, latest: values[(end - 1) % size],
  }
}

/** 每个像素桶保留按时间顺序排列的极值点，不能用等间隔跳点替代。 */
export function tracePath(
  trace: Trace, signal: Signal, range: WindowRange, width: number,
  visit: (index: number, value: number) => void,
) {
  const begin = Math.max(range.start, trace.start)
  const end = Math.min(trace.end, range.end)
  const stride = Math.max(1, Math.ceil((range.end - range.start) / Math.max(1, width)))
  const values = trace[signal], size = trace.capacity
  for (let j = begin; j < end; j += stride) {
    let lo = j, hi = j
    const stop = Math.min(j + stride, end)
    for (let k = j + 1; k < stop; k++) {
      if (values[k % size] < values[lo % size]) lo = k
      if (values[k % size] > values[hi % size]) hi = k
    }
    const a = Math.min(lo, hi), b = Math.max(lo, hi)
    visit(a, values[a % size])
    if (b !== a) visit(b, values[b % size])
    if (stop === end && b < end - 1) visit(end - 1, values[(end - 1) % size])
  }
}

export function scopeCSV(
  traces: [Trace, Trace], probes: Probes, names: string[], range: WindowRange, dt: number,
) {
  const headers = probes.map((probe, i) => `${i ? 'B' : 'A'}_${names[i]}_${probe.signal === 'v' ? 'V' : 'A'}`)
  let csv = csvLine(['时间_s', ...headers])
  const end = Math.min(range.end, Math.max(traces[0].end, traces[1].end))
  for (let j = range.start; j < end; j++) {
    const a = traces[0].value(probes[0].signal, j)
    const b = traces[1].value(probes[1].signal, j)
    if (a !== null || b !== null) csv += csvLine([j * dt, a, b])
  }
  return csv
}
