import { useMemo, useState } from 'react'
import { Activity, ChevronDown, ChevronUp, Download } from 'lucide-react'
import { displayName, tools } from '../editor/tools.ts'
import { isDevice, type CircuitElement } from '../sim/model.ts'
import { format } from '../sim/units.ts'
import type { Controls, Simulation } from '../scope/simulation.ts'
import { measure, scopeCSV, visibleRange, type Channel, type Signal } from '../scope/traces.ts'
import { cursorFraction, cursorStep, signalUnit, traceScales, type Drawing } from '../scope/draw.ts'
import { useOscilloscope } from '../hooks/useOscilloscope.ts'
import { useFrame } from '../hooks/useSimulation.ts'
import { download } from '../io/download.ts'
import { Modal } from './Modal.tsx'
import { IconButton } from './Controls.tsx'

interface Props {
  sim: Simulation
  controls: Controls
  elements: CircuitElement[]
  name: string
}

const channels = [0, 1] as const
const channelName = ['A', 'B']

function ProbeDialog({ elements, sim, ch, close }: Pick<Props, 'elements' | 'sim'> & { ch: Channel, close: () => void }) {
  const probe = sim.getControls().probes[ch]
  const [id, setId] = useState(probe.id)
  const [signal, setSignal] = useState<Signal>(probe.signal)
  const selected = elements.find(e => e.id === id)
  const current = selected && isDevice(selected)
  return (
    <Modal title={`通道 ${channelName[ch]} · 探针设置`} close={close}>
      <div className="modal-stack">
        <label className="field">测量对象
          <select value={id} onChange={e => { setId(e.target.value); setSignal('v') }}>
            {elements.map((el, i) => <option value={el.id} key={el.id}>
              {i + 1}. {displayName(el)} · {tools[el.type].name}
            </option>)}
          </select>
        </label>
        <div className="tabs">
          <button aria-pressed={signal === 'v'} onClick={() => setSignal('v')}>电压 V</button>
          <button aria-pressed={signal === 'i'} disabled={!current} onClick={() => setSignal('i')}>电流 A</button>
        </div>
        <p className="subtle">{current
          ? '电压为两端电位差。电压源以向外供电为正，其余元件以起点流向终点为正。'
          : '端子、导线、接地和标签测量相对地的电压。'}</p>
        {ch === 0 && <p className="subtle">在画布上单选元件时，通道 A 会跟随所选元件。</p>}
        <button className="primary" onClick={() => { sim.setProbe(ch, { id, signal }); close() }}>应用探针</button>
      </div>
    </Modal>
  )
}

function TraceDisplay({ sim, controls, span, zoom }: Pick<Props, 'sim' | 'controls'> & { span: number, zoom: number }) {
  const { dt, probes } = controls
  const frame = useFrame(sim)
  const [cursor, setCursor] = useState<number | null>(null)
  const { range, stats } = useMemo(() => {
    const range = visibleRange(frame.steps, dt, span)
    const stats: Drawing['stats'] = [
      measure(sim.traces[0], probes[0].signal, range, dt),
      measure(sim.traces[1], probes[1].signal, range, dt),
    ]
    return { range, stats }
  }, [sim, frame.steps, dt, probes, span])
  const drawing = { range, traces: sim.traces, stats, probes, dt, zoom, cursor }
  const ref = useOscilloscope(drawing)
  const scales = traceScales(drawing)
  return <>
    <div className="trace-display">
      <canvas ref={ref} tabIndex={0} aria-label="双通道波形，按左右键移动光标，按 Esc 清除"
        onPointerMove={e => {
          const rect = e.currentTarget.getBoundingClientRect()
          setCursor(cursorFraction(e.clientX - rect.left, rect.width, probes))
        }}
        onPointerDown={e => {
          const rect = e.currentTarget.getBoundingClientRect()
          setCursor(cursorFraction(e.clientX - rect.left, rect.width, probes))
        }}
        onPointerLeave={e => { if (e.pointerType === 'mouse') setCursor(null) }}
        onBlur={() => setCursor(null)}
        onKeyDown={e => {
          if (['ArrowLeft', 'ArrowRight', 'Escape'].includes(e.key)) {
            e.preventDefault()
            e.stopPropagation()
            if (e.key === 'Escape') setCursor(null)
            else setCursor(Math.min(1, Math.max(0, (cursor ?? 0.5) + (e.key === 'ArrowLeft' ? -0.01 : 0.01))))
          }
        }} />
    </div>
    <div className="measurements" aria-label="窗口测量">
      {channels.map(ch => {
        const stat = stats[ch]
        const { signal } = probes[ch]
        const unit = signalUnit(signal)
        const value = cursor === null ? stat?.latest : sim.traces[ch].value(signal, cursorStep(range, cursor))
        return <div key={ch} className={`measure ch-${ch}`}>
          <strong><i>{channelName[ch]}</i>{format(value, unit, 4)}</strong>
          <span><small>峰峰值</small>{format(stat?.pp, unit)}</span>
          <span><small>有效值</small>{format(stat?.rms, unit)}</span>
          <span><small>平均值</small>{format(stat?.mean, unit)}</span>
          <span><small>频率</small>{format(stat?.frequency, 'Hz')}</span>
          <span className="per-div">{format(scales[ch].div, unit)}/格</span>
        </div>
      })}
    </div>
  </>
}

function ScopeTime({ sim }: Pick<Props, 'sim'>) {
  const frame = useFrame(sim)
  return <time className="scope-time">{format(frame.time, 's', 5)}</time>
}

export function Oscilloscope({ sim, controls, elements, name }: Props) {
  const [open, setOpen] = useState(true)
  const [span, setSpan] = useState(40)
  const [zoom, setZoom] = useState(1)
  const [editing, setEditing] = useState<Channel | null>(null)
  const { status, probes, dt } = controls
  const names = probes.map(p => {
    const el = elements.find(el => el.id === p.id)
    return el ? displayName(el) : '未设置'
  })
  function exportData() {
    const range = visibleRange(sim.getFrame().steps, dt, span)
    download(name + '-波形', scopeCSV(sim.traces, probes, names, range, dt), 'csv')
  }
  return <section className={`scope${open ? ' expanded' : ''}`} aria-label="示波器">
    <header className="scope-bar">
      <h2><Activity size={18} />示波器</h2>
      {status === 'preview' && <span className="preview-badge">预览</span>}
      <ScopeTime sim={sim} />
      {open && <div className="scope-probes">
        {channels.map(ch => <button key={ch} className={`channel ch-${ch}`} disabled={!elements.length}
          aria-label={`设置通道 ${channelName[ch]}`} onClick={() => setEditing(ch)}>
          <i>{channelName[ch]}</i><span>{names[ch]}</span><small>{signalUnit(probes[ch].signal)}</small><ChevronDown size={13} />
        </button>)}
      </div>}
      {open && <div className="scope-scales">
        <label><span>时基</span>
          <select value={span} aria-label="时基" onChange={e => setSpan(Number(e.target.value))}>
            {[0.5, 1, 2, 5, 10, 20, 40, 50, 100, 200].map(ms => <option value={ms} key={ms}>{ms} ms</option>)}
          </select>
        </label>
        <label><span>幅度</span>
          <select value={zoom} aria-label="Y 轴幅度" onChange={e => setZoom(Number(e.target.value))}>
            {[0.2, 0.5, 1, 1.5, 2, 3, 4, 5].map(y => <option value={y} key={y}>{y}×</option>)}
          </select>
        </label>
      </div>}
      <div className="scope-actions">
        <IconButton label="导出波形 CSV" onClick={exportData} disabled={status === 'idle'}><Download /><span>CSV</span></IconButton>
        <IconButton label={open ? '折叠示波器' : '展开示波器'} aria-expanded={open} onClick={() => setOpen(v => !v)}>
          {open ? <ChevronDown /> : <ChevronUp />}
        </IconButton>
      </div>
    </header>
    {open && <TraceDisplay sim={sim} controls={controls} span={span} zoom={zoom} />}
    {editing !== null && <ProbeDialog sim={sim} elements={elements} ch={editing} close={() => setEditing(null)} />}
  </section>
}
