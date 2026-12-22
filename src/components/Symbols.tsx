import { Hand, MousePointer2, Move, Trash2 } from 'lucide-react'
import type { DeviceType, Wave } from '../sim/model.ts'
import type { Tool } from '../editor/tools.ts'

const paths: Record<Wave, string> = {
  DC: 'M-9 0H9',
  AC: 'M-10 0 Q-5 -10 0 0 T10 0',
  STEP: 'M-10 4H-2V-4H10',
  SQUARE: 'M-10 4H-7V-4H0V4H7V-4H10',
  TRIANGLE: 'M-10 0L-5 -5L5 5L10 0',
  PULSE: 'M-10 4H-6L-5 -4H-1L0 4H10',
  EXP: 'M-10 4H-7Q-4 -5 0 -5Q1 4 10 4',
}

export function WaveMark({ type }: { type: Wave }) {
  return <path d={paths[type]} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
}

/** 坐标原点在元件中心，p1 位于左侧。工具图标与原理图共享电气符号。 */
export function SymbolBody({ type, on, wave, angle = 0 }: {
  type: DeviceType, on?: boolean, wave?: Wave, angle?: number,
}) {
  switch (type) {
    case 'resistor': return <path d="M-18 0h3l3 -7 6 14 6 -14 6 14 6 -14 3 7h3" />
    case 'capacitor': return <path d="M-18 0H-4M-4 -12V12M4 -12V12M4 0H18" />
    case 'inductor': return <path d="M-18 0h1a4.25 8 0 0 1 8.5 0a4.25 8 0 0 1 8.5 0a4.25 8 0 0 1 8.5 0a4.25 8 0 0 1 8.5 0h1" />
    case 'diode': return <path d="M-18 0H-8M-8 -10V10L8 0ZM8 -10V10M8 0H18" className={on ? 'conducting' : ''} />
    case 'switch': return <>
      <path d={on ? 'M-18 0H18' : 'M-18 0H-11L9 -10M11 0H18'} />
      <circle cx="-11" r="2.5" className="symbol-fill" /><circle cx="11" r="2.5" className="symbol-fill" />
    </>
    case 'vcvs':
    case 'vccs':
    case 'voltage':
    case 'current': {
      const controlled = type === 'vcvs' || type === 'vccs'
      const current = type === 'current' || type === 'vccs'
      const ac = wave && wave !== 'DC'
      return <>
        {controlled
          ? <path d="M-18 0L0 -15 18 0 0 15Z" className="symbol-fill" />
          : <><path d="M-18 0H-15M15 0H18" /><circle r="15" className="symbol-fill" /></>}
        {current
          ? <path d="M-8 0H8M2 -5L8 0 2 5" />
          : ac
            ? <g transform={`rotate(${-angle})`}><WaveMark type={wave} /></g>
            : <path d="M-9 0H-3M-6 -3V3M6 -3V3" />}
        {ac && !current && <path d="M-20 -14H-14M-17 -17V-11M17 -17V-11" strokeWidth="1.4" />}
      </>
    }
  }
}

export function ToolIcon({ tool, size = 24 }: { tool: Tool, size?: number }) {
  if (tool === 'select') return <MousePointer2 size={size - 4} />
  if (tool === 'pan') return <Hand size={size - 4} />
  if (tool === 'move') return <Move size={size - 4} />
  if (tool === 'delete') return <Trash2 size={size - 4} />
  return (
    <svg width={size} height={size} viewBox="-22 -22 44 44" fill="none" stroke="currentColor"
      strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.7" aria-hidden="true">
      {tool === 'wire' ? <><path d="M-14 7V0H14V-7" /><circle cx="-14" cy="10" r="3" /><circle cx="14" cy="-10" r="3" /></>
        : tool === 'ground' ? <path d="M0 -15V2M-15 2H15M-10 8H10M-4 14H4" />
        : tool === 'label' ? <path d="M-16 0L-6 -10H16V10H-6ZM-6 0H-5" />
        : tool === 'terminal' ? <><path d="M-18 0H-2" /><circle cx="7" r="9" /><circle cx="7" r="2" /></>
        : <SymbolBody type={tool} />}
    </svg>
  )
}
