import { memo, useMemo } from 'react'
import {
  AlertCircle, ClipboardPaste, Focus, Minus, Plus, Redo2, Route, Undo2, Tag, X, SlidersHorizontal, Shapes,
} from 'lucide-react'
import { GRID } from '../editor/geometry.ts'
import { tools } from '../editor/tools.ts'
import type { Editor } from '../hooks/useEditor.ts'
import { useViewport } from '../hooks/useViewport.ts'
import { useDrawing } from '../hooks/useDrawing.ts'
import { useFrame } from '../hooks/useSimulation.ts'
import { intersection } from '../sim/netlist.ts'
import { isDevice, pointsOf, ptToStr, wireSegments, type CircuitElement } from '../sim/model.ts'
import { format } from '../sim/units.ts'
import type { Simulation, Controls } from '../scope/simulation.ts'
import type { Probes } from '../scope/traces.ts'
import { IconButton, ToolButton } from './Controls.tsx'
import { ElementShape } from './ElementShape.tsx'

interface Props {
  editor: Editor
  sim: Simulation
  controls: Controls
  openLibrary: () => void
  openInspector: () => void
}

function Toolbar({ editor, viewport }: { editor: Editor, viewport: ReturnType<typeof useViewport> }) {
  return (
    <div className="canvas-tools" role="group" aria-label="画布工具">
      <div className="tool-group desktop-pointers">
        <ToolButton editor={editor} tool="select" />
        <ToolButton editor={editor} tool="move" />
        <ToolButton editor={editor} tool="pan" />
        <ToolButton editor={editor} tool="wire" />
        <ToolButton editor={editor} tool="delete" />
      </div>
      <div className="tool-group">
        <IconButton label="撤销" shortcut="Ctrl+Z" disabled={!editor.canUndo} onClick={editor.undo}><Undo2 /></IconButton>
        <IconButton label="重做" shortcut="Ctrl+Y" disabled={!editor.canRedo} onClick={editor.redo}><Redo2 /></IconButton>
        <IconButton label="粘贴" shortcut="Ctrl+V" className="paste-tool" disabled={editor.live} onClick={() => editor.paste()}><ClipboardPaste /></IconButton>
      </div>
      <div className="tool-group">
        <IconButton label="正交布线" pressed={editor.orthogonal} onClick={editor.toggleOrthogonal}>
          <Route /><span className="wide-label">正交</span>
        </IconButton>
        <IconButton label="节点电压" pressed={editor.showNodes} onClick={editor.toggleNodes}><Tag /></IconButton>
      </div>
      <div className="tool-group zoom-tools">
        <IconButton label="缩小" onClick={() => viewport.zoom(1 / 1.2)}><Minus /></IconButton>
        <span className="zoom-value">{Math.round(viewport.view.scale * 100)}%</span>
        <IconButton label="放大" onClick={() => viewport.zoom(1.2)}><Plus /></IconButton>
        <IconButton label="适应画布" shortcut="F" onClick={viewport.fit}><Focus /></IconButton>
      </div>
    </div>
  )
}

const Junctions = memo(function Junctions({ elements }: { elements: CircuitElement[] }) {
  const dots = useMemo(() => {
    const all = elements.flatMap(pointsOf)
    const points = new Map(all.map(p => [ptToStr(p), p]))
    const segments = elements.flatMap(el => el.type === 'wire' ? wireSegments(el) : [])
    segments.forEach(([a, b], i) => {
      for (let j = 0; j < i; j++) {
        const p = intersection(a, b, ...segments[j])
        if (p) points.set(ptToStr(p), p)
      }
    })
    return [...points]
  }, [elements])
  return <g className="junctions" pointerEvents="none">
    {dots.map(([key, p]) => <circle key={key} cx={p.x} cy={p.y} r="2.5" />)}
  </g>
})

const ProbeTags = memo(function ProbeTags({ elements, probes }: { elements: CircuitElement[], probes: Probes }) {
  return <g pointerEvents="none">{probes.map((probe, index) => {
    const el = elements.find(e => e.id === probe.id)
    if (!el) return null
    const device = isDevice(el)
    const offset = probes[0].id === probes[1].id && index ? 21 : 0
    const x = device ? (el.p1.x + el.p2.x) / 2 + 28 + offset : el.p1.x - 13 - offset
    const y = device ? (el.p1.y + el.p2.y) / 2 + 22 : el.p1.y - 15
    return <g key={index} transform={`translate(${x} ${y})`} className={`probe-tag ch-${index}`}>
      <rect x="-7.5" y="-7.5" width="15" height="15" rx="4" />
      <text textAnchor="middle" y="3.5">{index ? 'B' : 'A'}</text>
    </g>
  })}</g>
})

function Schematic({ elements, sim, controls, editor }: Pick<Props, 'sim' | 'editor' | 'controls'> & { elements: CircuitElement[] }) {
  const frame = useFrame(sim)
  const labels = editor.live && editor.showNodes
  return <>
    {elements.map(el => <ElementShape key={el.id} el={el} selected={editor.ids.includes(el.id)}
      on={editor.live ? frame.switches[el.id] : undefined} />)}
    <Junctions elements={elements} />
    <ProbeTags elements={elements} probes={controls.probes} />
    {labels && <g className="voltage-labels" pointerEvents="none">
      {Object.entries(frame.nodes).map(([key, v]) => {
        const [x, y] = key.split(',').map(Number)
        return <text key={key} x={x + 7} y={y + 15}>{format(v, 'V')}</text>
      })}
    </g>}
  </>
}

export function CircuitCanvas({ editor, sim, controls, openLibrary, openInspector }: Props) {
  const viewport = useViewport(editor.elements)
  const { svg, view: { scale, x, y } } = viewport
  const { draft, handlers } = useDrawing(editor, viewport)
  const box = draft.box
  const step = GRID * scale * (scale < 0.5 ? 2 : 1)
  const hint = editor.live ? '点击元件切换探针 A，点击手动开关切换通断' : tools[editor.tool].help
  return (
    <section className="canvas-area" aria-label="原理图编辑器">
      <Toolbar editor={editor} viewport={viewport} />
      <div className="sheet">
        <svg ref={svg} aria-label="电路画布" className="schematic" data-tool={editor.live ? 'probe' : editor.tool}
          onContextMenu={e => e.preventDefault()} {...handlers}>
          <defs>
            <pattern id="grid" x={x - step / 2} y={y - step / 2} width={step} height={step} patternUnits="userSpaceOnUse">
              <circle cx={step / 2} cy={step / 2} r="1.05" className="grid-dot" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#grid)" />
          <g transform={`translate(${x} ${y}) scale(${scale})`} className="diagram">
            <Schematic editor={editor} controls={controls} sim={sim} elements={draft.elements ?? editor.elements} />
            {draft.ghost && <g className="ghost"><ElementShape el={draft.ghost} selected /></g>}
            {box && <rect className="selection-box" x={box.left} y={box.top} width={box.width} height={box.height} />}
          </g>
        </svg>
        {!editor.elements.length && !draft.ghost && <div className="empty-sheet">
          <Shapes size={32} /><strong>从一个元件开始</strong><span>选择元件后在画布上点按或拖拽放置</span>
        </div>}
        {controls.error && <div className="canvas-error" role="alert">
          <AlertCircle size={18} /><span>{controls.error}</span>
          <IconButton label="关闭错误提示" onClick={sim.dismissError}><X /></IconButton>
        </div>}
        <div className="status-hint">
          <span>{editor.ids.length > 1 ? `已选 ${editor.ids.length} 个元件` : tools[editor.tool].name}</span>
          <span className="desktop-hint">{hint}</span>
          <span className="mobile-hint">{editor.live ? '点按元件探测，双指缩放画布' : editor.tool === 'select'
            ? '点按查看属性，拖拽框选，双指缩放'
            : editor.tool === 'wire' ? '从起点拖到终点，交叉处自动相连' : hint}</span>
        </div>
      </div>
      <div className="mobile-tools">
        <IconButton label="打开元件库" onClick={openLibrary}><Shapes /><span>元件</span></IconButton>
        {(['select', 'move', 'wire', 'resistor', 'voltage', 'ground'] as const).map(tool =>
          <ToolButton editor={editor} key={tool} tool={tool} text />)}
        <IconButton label="打开属性面板" onClick={openInspector}><SlidersHorizontal /><span>属性</span></IconButton>
      </div>
    </section>
  )
}
