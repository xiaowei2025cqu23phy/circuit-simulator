import { format } from '../sim/units.ts'
import { clamp } from '../sim/model.ts'
import { tracePath, type Trace, type Measurements, type Probes, type Signal, type WindowRange } from './traces.ts'

export const traceColors = ['#46dfc4', '#ffb469']
export const signalUnit = (type: Signal) => type === 'v' ? 'V' : 'A'
type Readings = [Measurements | null, Measurements | null]
export interface Drawing {
  traces: [Trace, Trace]
  probes: Probes
  stats: Readings
  range: WindowRange
  dt: number
  zoom: number
  cursor: number | null
}

function scaleFor(data: Readings, zoom: number) {
  const stats = data.filter((s): s is Measurements => !!s)
  const min = Math.min(...stats.map(s => s.min))
  const max = Math.max(...stats.map(s => s.max))
  if (!stats.length) return { center: 0, div: 1 }
  const center = min < 0 && max > 0 ? 0 : (min + max) / 2
  const radius = Math.max(max - center, center - min, Math.abs(center) * 0.01, 1e-9)
  const base = 10 ** Math.floor(Math.log10(radius / 2.7))
  const div = Math.ceil(radius / (2.7 * base)) * base / zoom
  return { center, div }
}

export function traceScales({ stats, probes, zoom }: Pick<Drawing, 'stats' | 'probes' | 'zoom'>) {
  if (probes[0].signal !== probes[1].signal) {
    return [scaleFor([stats[0], null], zoom), scaleFor([null, stats[1]], zoom)]
  }
  const common = scaleFor(stats, zoom)
  return [common, common]
}

function pad(width: number, mixed: boolean) {
  return { left: width < 520 ? 51 : 67, right: mixed ? (width < 520 ? 51 : 67) : 20 }
}

export function cursorFraction(x: number, width: number, probes: Probes) {
  const { left, right } = pad(width, probes[0].signal !== probes[1].signal)
  return clamp((x - left) / (width - left - right), 0, 1)
}

export function cursorStep(range: WindowRange, cursor: number) {
  return Math.round(range.start + cursor * (range.end - range.start - 1))
}

/** 以 CSS 像素绘制，调用方设置 DPR。两路同量纲共用纵轴，不同量纲使用左右轴。 */
export function drawScope(ctx: CanvasRenderingContext2D, width: number, height: number, data: Drawing) {
  const { range, dt, cursor, probes, stats, traces } = data
  const mixed = probes[0].signal !== probes[1].signal
  const { left, right } = pad(width, mixed)
  const w = width - left - right
  const top = 15, h = height - top - 26
  ctx.clearRect(0, 0, width, height)
  if (w < 30 || h < 12) return
  const scales = traceScales(data)
  const steps = range.end - range.start - 1
  const xAt = (j: number) => left + (j - range.start) / steps * w
  const yAt = (v: number, ch: number) => top + h * (0.5 - (v - scales[ch].center) / (6 * scales[ch].div))
  const line = (x: number, y: number, x2: number, y2: number, color: string) => {
    ctx.strokeStyle = color
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x2, y2)
    ctx.stroke()
  }
  const font = `${width < 520 ? 10 : 11}px Consolas, monospace`
  ctx.font = font
  ctx.textBaseline = 'middle'
  ctx.lineWidth = 1
  ctx.textAlign = 'center'
  const cols = w < 400 ? 4 : 8
  const decimals = dt * steps < 0.001 ? 3 : dt * steps < 0.01 ? 2 : 1
  for (let i = 0; i <= cols; i++) {
    const x = left + i / cols * w
    line(x, top, x, top + h, '#28374a')
    ctx.fillStyle = '#a6b6c9'
    const ms = (range.start + i / cols * steps) * dt * 1000
    const label = Number(ms.toFixed(decimals)).toString() + (i === cols ? ' ms' : '')
    ctx.fillText(label, Math.min(x, width - 6 - ctx.measureText(label).width / 2), top + h + 16)
  }
  for (let i = 0; i <= 6; i++) {
    const y = top + i / 6 * h
    line(left, y, left + w, y, i === 3 ? '#526075' : '#28374a')
    if (h < 100 && i % 2) continue
    for (let ch = 0; ch < (mixed ? 2 : 1); ch++) {
      const v = scales[ch].center + (3 - i) * scales[ch].div
      ctx.textAlign = ch === 0 ? 'right' : 'left'
      ctx.fillStyle = mixed ? traceColors[ch] : '#a6b6c9'
      ctx.fillText(format(v, signalUnit(probes[ch].signal)), ch ? left + w + 6 : left - 8, y, left - 10)
    }
  }
  if (!stats[0] && !stats[1]) {
    ctx.textAlign = 'center'
    ctx.fillStyle = '#c6d2e3'
    ctx.font = '13px system-ui'
    ctx.fillText('运行仿真以采集波形', left + w / 2, top + h / 2 - 12)
    return
  }

  ctx.save()
  ctx.beginPath()
  ctx.rect(left - 1, top - 1, w + 2, h + 2)
  ctx.clip()
  ctx.lineWidth = 1.9
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  for (const ch of [1, 0]) {
    const trace = traces[ch]
    ctx.beginPath()
    ctx.strokeStyle = traceColors[ch]
    tracePath(trace, probes[ch].signal, range, w, (index, v) => ctx.lineTo(xAt(index), yAt(v, ch)))
    ctx.stroke()
    // 单步或刚切换探针时只有一个采样点，单独绘制端点才能看见读数。
    const latest = stats[ch]?.latest
    if (latest !== undefined && (stats[ch]?.count === 1 || trace.end < range.end)) {
      ctx.beginPath()
      ctx.arc(xAt(Math.min(trace.end, range.end) - 1), yAt(latest, ch), 3.2, 0, 2 * Math.PI)
      ctx.fillStyle = traceColors[ch]
      ctx.fill()
    }
  }
  ctx.restore()
  if (cursor === null) return
  const index = cursorStep(range, cursor)
  const x = xAt(index)
  ctx.setLineDash([3, 3])
  line(x, top, x, top + h, '#dde6ef')
  ctx.setLineDash([])
  for (let ch = 0; ch < 2; ch++) {
    const v = traces[ch].value(probes[ch].signal, index)
    if (v === null) continue
    const y = yAt(v, ch)
    if (y < top || y > top + h) continue
    ctx.beginPath()
    ctx.arc(x, y, 4, 0, 2 * Math.PI)
    ctx.fillStyle = traceColors[ch]
    ctx.fill()
    ctx.strokeStyle = '#08121f'
    ctx.stroke()
  }
  const label = format(index * dt, 's', 6)
  const labelWidth = ctx.measureText(label).width + 12
  const labelX = clamp(x + 6, left, width - labelWidth - right)
  ctx.fillStyle = '#e0ecf7'
  ctx.fillRect(labelX, top, labelWidth, 19)
  ctx.fillStyle = '#132334'
  ctx.textAlign = 'center'
  ctx.fillText(label, labelX + labelWidth / 2, top + 10)
}
