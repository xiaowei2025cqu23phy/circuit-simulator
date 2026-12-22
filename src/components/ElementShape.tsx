import { memo } from 'react'
import { isDevice, isControlled, pins, type CircuitElement, type Controlled, type Point } from '../sim/model.ts'
import { valueLabel } from '../sim/units.ts'
import { switchOn } from '../sim/sources.ts'
import { displayName, tools } from '../editor/tools.ts'
import { SymbolBody } from './Symbols.tsx'

const line = (a: Point, b: Point) => `M${a.x} ${a.y}L${b.x} ${b.y}`

function ControlPins({ el, mid }: { el: Controlled, mid: Point }) {
  return <g className="control-pins">
    {([el.cp, el.cn]).map((p, i) => {
      const dx = mid.x - p.x, dy = mid.y - p.y
      const f = Math.max(0, 1 - 19 / Math.max(1, Math.hypot(dx, dy)))
      const point = { x: p.x + f * dx, y: p.y + f * dy }
      return <g key={i}>
        <path d={line(p, point)} strokeDasharray="3 4" strokeWidth="1.5" />
        <circle cx={p.x} cy={p.y} r="3.5" className="symbol-fill" />
        <text x={p.x + (dx >= 0 ? 7 : -7)} y={p.y + (dy > 0 ? -9 : 17)}
          textAnchor={dx >= 0 ? 'start' : 'end'}>{i ? 'C−' : 'C+'}</text>
      </g>
    })}
  </g>
}

function Shape({ el, on }: { el: CircuitElement, on?: boolean }) {
  const { p1, p2 } = el
  if (el.type === 'wire') {
    return <path className="circuit-wire" d={el.bend ? line(p1, el.bend) + line(el.bend, el.p2) : line(p1, el.p2)} />
  }
  if (!isDevice(el) || !p2) {
    return <g transform={`translate(${p1.x} ${p1.y})`}>
      {el.type === 'ground' ? <path d="M0 0V10M-11 10H11M-7 14H7M-3 18H3" />
        : <>
          {el.type === 'label' ? <path d="M0 0L10 -10H22" /> : <circle r="5" className="symbol-fill" />}
          <text x={el.type === 'label' ? 12 : 7} y={el.type === 'label' ? -15 : -11}>{displayName(el)}</text>
        </>}
    </g>
  }

  const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 }
  const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180 / Math.PI
  const half = Math.hypot(p2.x - p1.x, p2.y - p1.y) / 2
  const scale = Math.min(1, half / 21)
  const vertical = Math.abs(p2.y - p1.y) > Math.abs(p2.x - p1.x)
  const left = el.type === 'voltage' || el.type === 'current'
  const anchor = vertical ? (left ? 'end' : 'start') : 'middle'
  const x = vertical ? (left ? -25 : 23) : 0
  const y = vertical ? -3 : -30
  const value = valueLabel(el)

  return <>
    {isControlled(el) && <ControlPins el={el} mid={mid} />}
    <g transform={`translate(${mid.x} ${mid.y})`}>
      <g transform={`rotate(${angle})`}>
        <path d={`M${-half} 0H${-18 * scale}M${18 * scale} 0H${half}`} />
        <g transform={`scale(${scale})`}>
          <SymbolBody type={el.type} angle={angle} wave={'waveType' in el ? el.waveType : undefined}
            on={on ?? (el.type === 'switch' && switchOn(el, 0))} />
        </g>
      </g>
      <text x={x} y={y} textAnchor={anchor}>{el.name}</text>
      <text x={x} y={y + 14} textAnchor={anchor} className="device-value">
        {el.type === 'diode' ? (on ? '导通' : '0.7 V') : el.type === 'switch' && on !== undefined ? on ? '闭合' : '断开' : value}
      </text>
    </g>
  </>
}

export const ElementShape = memo(function ElementShape({ el, selected, on }: {
  el: CircuitElement, selected?: boolean, on?: boolean,
}) {
  return (
    <g className={`element${selected ? ' selected' : ''}`} data-element={el.id}>
      <title>{tools[el.type].name} {el.name || ''}</title>
      <Shape el={el} on={on} />
      {selected && pins.map(pin => {
        const p = el[pin]
        if (!p || (pin === 'p2' && !isDevice(el) && el.type !== 'wire')) return null
        return <circle key={pin} className="handle" cx={p.x} cy={p.y} r="4.5" />
      })}
    </g>
  )
})
