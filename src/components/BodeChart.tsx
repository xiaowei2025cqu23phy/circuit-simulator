import { useLayoutEffect, useRef, useState } from 'react'
import type { SweepPoint } from '../sim/analysis.ts'
import { clamp } from '../sim/model.ts'
import { format } from '../sim/units.ts'

type Value = 'db' | 'phase'

function axis(points: SweepPoint[], key: Value, top: number) {
  const values = points.map(p => p[key]).filter((v): v is number => v !== null)
  const min = Math.min(...values), max = Math.max(...values)
  const padding = Math.max((max - min) * 0.1, 0.5)
  const lo = Math.floor(min - padding)
  const hi = Math.ceil(max + padding)
  const y = (v: number) => top + (hi - v) / (hi - lo) * 101
  let path = '', move = true
  points.forEach((p, i) => {
    const v = p[key]
    if (v === null) move = true
    else {
      path += `${move ? 'M' : 'L'}${i} ${y(v).toFixed(3)} `
      move = false
    }
  })
  return { key, path, top, y, lo, hi }
}

export function BodeChart({ points }: { points: SweepPoint[] }) {
  const svg = useRef<SVGSVGElement>(null)
  const [width, setWidth] = useState(660)
  const [index, setIndex] = useState(Math.floor(points.length / 2))
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)))
    observer.observe(svg.current!)
    return () => observer.disconnect()
  }, [])
  const last = points.length - 1
  const selected = points[index]
  const left = 48, w = width - left - 26
  const x = (i: number) => left + w * i / last
  const axes = [axis(points, 'db', 17), axis(points, 'phase', 155)]
  const ticks = Math.max(2, Math.min(8, Math.floor(w / 76)))
  const change = (clientX: number) => {
    const rect = svg.current!.getBoundingClientRect()
    const offset = (clientX - rect.left) * width / rect.width - left
    setIndex(clamp(Math.round(offset / w * last), 0, last))
  }

  return <div className="bode">
    <div className="bode-values">
      <span>频率 <b>{format(selected.frequency, 'Hz', 5)}</b></span>
      <span>增益 <b>{selected.db === null ? '−∞' : selected.db.toFixed(2)} dB</b></span>
      <span>相位 <b>{selected.phase === null ? '—' : selected.phase.toFixed(2) + '°'}</b></span>
    </div>
    <svg tabIndex={0} aria-label="波特图，横轴为对数频率，左右键移动光标" role="img" ref={svg}
      viewBox={`0 0 ${width} 290`}
      onPointerDown={e => change(e.clientX)} onPointerMove={e => change(e.clientX)}
      onKeyDown={e => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault()
          setIndex(i => clamp(i + (e.key === 'ArrowLeft' ? -1 : 1), 0, last))
        }
      }}>
      {Array.from({ length: ticks + 1 }, (_, i) => {
        const j = Math.round(last * i / ticks)
        return <g key={i}>
          <path d={`M${x(j)} 17V118M${x(j)} 155V256`} stroke="var(--line)" />
          <text x={x(j)} y={278} textAnchor={i === ticks ? 'end' : 'middle'}>{format(points[j].frequency, 'Hz')}</text>
        </g>
      })}
      {axes.map(({ key, path, y, hi, lo, top }) => <g key={key} className={key === 'db' ? 'gain' : 'phase'}>
        <text x="8" y={top - 5} className="axis-title">{key === 'db' ? 'dB' : '°'}</text>
        {path ? <>
          {[0, 0.5, 1].map(t => {
            const v = lo + t * (hi - lo)
            return <g key={t}>
              <text x={left - 6} y={y(v) + 4} textAnchor="end">{v}</text>
              <path d={`M${left} ${y(v)}H${left + w}`} stroke="var(--line)" />
            </g>
          })}
          <g transform={`translate(${left} 0) scale(${w / last} 1)`}>
            <path d={path} vectorEffect="non-scaling-stroke" fill="none" stroke="currentColor" strokeWidth="2.3" />
          </g>
          {selected[key] !== null && <circle cx={x(index)} cy={y(selected[key])} r="4" fill="currentColor" />}
        </> : <text x={left + 12} y={top + 56}>零传输，无法显示{key === 'db' ? '分贝' : '相位'}</text>}
      </g>)}
      <path d={`M${x(index)} 17V256`} stroke="var(--muted)" strokeDasharray="4 4" />
    </svg>
  </div>
}
