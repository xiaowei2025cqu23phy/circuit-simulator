import { Copy, CopyPlus, MousePointer2, RotateCw, Settings2, SlidersHorizontal, Trash2 } from 'lucide-react'
import { tools, displayName } from '../editor/tools.ts'
import type { Editor } from '../hooks/useEditor.ts'
import { useFrame } from '../hooks/useSimulation.ts'
import type { Controls, Simulation } from '../scope/simulation.ts'
import { isControlled, isDevice, isSource, type CircuitElement } from '../sim/model.ts'
import { format, units } from '../sim/units.ts'
import { NumberField } from './Fields.tsx'
import { ToolIcon } from './Symbols.tsx'
import { WaveformParams } from './WaveformParams.tsx'
import { IconButton } from './Controls.tsx'

export function SimulationSettings({ sim, controls }: { sim: Simulation, controls: Controls }) {
  return <section className="sim-settings">
    <div className="section-title"><Settings2 />仿真设置</div>
    <div className="settings-row">
      <label htmlFor="time-step">仿真步长</label>
      <select id="time-step" value={controls.dt} onChange={e => sim.setDt(Number(e.target.value))}>
        <option value={1e-4}>100 µs</option>
        <option value={1e-5}>10 µs</option>
        <option value={1e-6}>1 µs</option>
      </select>
    </div>
    <label className="settings-row">运行速度
      <input type="range" min="0.1" max="3" step="0.1" value={controls.speed}
        onChange={e => sim.setSpeed(Number(e.target.value))} />
      <span>{controls.speed.toFixed(1)}×</span>
    </label>
  </section>
}

function SelectedValues({ sim, el }: { sim: Simulation, el: CircuitElement }) {
  useFrame(sim)
  const reading = sim.read(el.id)
  if (!reading) return null
  return <dl className="live-values">
    <div><dt>电压</dt><dd>{format(reading.v, 'V', 4)}</dd></div>
    <div><dt>电流</dt><dd>{isDevice(el) ? format(reading.i, 'A', 4) : '—'}</dd></div>
  </dl>
}

function Parameters({ el, editor, sim }: { el: CircuitElement, editor: Editor, sim: Simulation }) {
  const { update } = editor
  const controlled = isControlled(el)
  const hasValue = controlled || el.type === 'resistor' || el.type === 'capacitor' || el.type === 'inductor'
  const onB = sim.getControls().probes[1].id === el.id
  return <div className="parameter-list" onBlurCapture={editor.endGroup}>
    <label className="field">元件名称
      <input type="text" value={el.name || ''} placeholder={tools[el.type].name}
        onChange={e => update({ name: e.target.value }, 'name')} />
    </label>
    {el.type === 'label' && <label className="field">网络名称
      <input value={el.value} onChange={e => update({ value: e.target.value }, 'value')} />
    </label>}
    {(el.type === 'terminal' || el.type === 'label') && <p className="subtle">同名端子与标签自动相连。GND 和 0V 连接到地。</p>}
    {hasValue && <>
      <NumberField label={el.type === 'vcvs' ? '电压增益' : el.type === 'vccs' ? '跨导' : '参数值'}
        unit={units[el.type]} value={el.value} min={controlled ? undefined : 0}
        onChange={v => update({ value: v }, 'value')} />
      <p className="subtle">当前值 {format(el.value, units[el.type], 5)}</p>
    </>}
    {controlled && <div className="note">
      <strong>{el.type === 'vcvs' ? 'Vout = A × (VC+ − VC−)' : 'Iout = gm × (VC+ − VC−)'}</strong>
      <p>虚线端 C+、C− 测量控制电压。拖动圆点可分别连接输入端与输出端。</p>
    </div>}
    {el.type === 'diode' && <p className="note">正向导通压降 0.7 V，导通内阻 50 mΩ，截止电阻 100 MΩ。</p>}
    {el.type === 'switch' && <>
      <label className="field">控制方式
        <select value={el.control} onChange={e => update({ control: e.target.value as typeof el.control })}>
          <option value="manual">手动开关</option><option value="time">定时开关</option><option value="pwm">周期 PWM</option>
        </select>
      </label>
      {el.control === 'manual' && <label className="field">开关状态
        <select value={el.state ? 'on' : 'off'} onChange={e => update({ state: e.target.value === 'on' })}>
          <option value="on">闭合</option><option value="off">断开</option>
        </select>
      </label>}
      {el.control === 'time' && <>
        <NumberField label="闭合时刻" unit="s" value={el.timeOn} onChange={timeOn => update({ timeOn }, 'timeOn')} />
        <NumberField label="断开时刻" unit="s" value={el.timeOff} onChange={timeOff => update({ timeOff }, 'timeOff')} />
        {el.timeOn > el.timeOff && <p className="form-error">闭合时刻晚于断开时刻，开关将保持断开。</p>}
      </>}
      {el.control === 'pwm' && <>
        <NumberField label="开关频率" unit="Hz" value={el.freq} min={1e-3} max={1e9}
          onChange={freq => update({ freq }, 'freq')} />
        <NumberField label="占空比" unit="%" value={el.duty} min={0} max={100}
          onChange={duty => update({ duty }, 'duty')} />
        <p className="subtle">每周期 {format(1 / el.freq, 's')}，从周期起点闭合 {format(el.duty / 100 / el.freq, 's')}。
          建议让闭合和断开时长均为仿真步长的整数倍。</p>
      </>}
    </>}
    {isSource(el) && <WaveformParams el={el} update={update} />}
    <SelectedValues sim={sim} el={el} />
    <div className="assign-probe">
      <button onClick={() => sim.setProbe(1, { id: el.id, signal: 'v' })}
        aria-pressed={onB && sim.getControls().probes[1].signal === 'v'}>B 测电压</button>
      {isDevice(el) && <button onClick={() => sim.setProbe(1, { id: el.id, signal: 'i' })}
        aria-pressed={onB && sim.getControls().probes[1].signal === 'i'}>B 测电流</button>}
    </div>
  </div>
}

export function Inspector({ editor, controls, sim }: { editor: Editor, controls: Controls, sim: Simulation }) {
  const { selected, selection } = editor
  const canTurn = !selected || isDevice(selected) || selected.type === 'wire'
  return <aside className="inspector panel" aria-label="属性与仿真设置">
    <h2 className="panel-title"><SlidersHorizontal />元件属性</h2>
    <div className="inspector-body" key={editor.ids.join(',')}>
      {selection.length > 0
        ? <>
          <div className="selection-heading">
            {selected ? <><ToolIcon tool={selected.type} size={28} /><strong>{tools[selected.type].name}</strong></>
              : <strong>已选 {selection.length} 个元件</strong>}
            <div className="selection-actions">
              <IconButton label="旋转 90°" shortcut="Shift+R" disabled={!canTurn || editor.live} onClick={editor.turn}><RotateCw /></IconButton>
              <IconButton label="复制" shortcut="Ctrl+C" onClick={editor.copy}><Copy /></IconButton>
              <IconButton label="创建副本" shortcut="Ctrl+D" disabled={editor.live} onClick={() => editor.paste(true)}><CopyPlus /></IconButton>
              <IconButton label="删除所选" shortcut="Delete" disabled={editor.live} onClick={() => editor.remove()}><Trash2 /></IconButton>
            </div>
          </div>
          {selected ? <Parameters el={selected} editor={editor} sim={sim} />
            : <p className="note">可整体移动、旋转、复制或删除选中元件。按住 Shift 点击可加选或移除。</p>}
        </>
        : <div className="no-selection">
          <MousePointer2 size={28} /><strong>选择元件查看属性</strong>
          <p>点击画布中的元件，或从下方列表中选择。</p>
        </div>}
      {!selected && editor.elements.length > 0 && <div className="element-list">
        {editor.elements.map(el => <button key={el.id} onClick={() => { editor.chooseTool('select'); editor.select([el.id]) }}>
          <ToolIcon tool={el.type} /><span>{displayName(el)}</span><small>{tools[el.type].name}</small>
        </button>)}
      </div>}
    </div>
    <SimulationSettings sim={sim} controls={controls} />
  </aside>
}
