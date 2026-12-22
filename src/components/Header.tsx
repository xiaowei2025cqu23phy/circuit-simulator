import {
  ChartNoAxesCombined, ChevronDown, CircleHelp, FolderOpen, Moon, MoreHorizontal,
  Pause, Play, Save, Square, StepForward, Sun,
} from 'lucide-react'
import { useFrame } from '../hooks/useSimulation.ts'
import type { Controls, Simulation } from '../scope/simulation.ts'
import { IconButton } from './Controls.tsx'

export interface Commands {
  project: () => void
  save: () => void
  analysis: () => void
  help: () => void
  more: () => void
  toggle: () => void
  step: () => void
  theme: () => void
}

export function ClockDisplay({ sim, controls }: { sim: Simulation, controls: Controls }) {
  const frame = useFrame(sim)
  const text = { idle: '就绪', preview: '就绪', running: '运行中', paused: '已暂停' }
  return <div className={`sim-clock ${controls.status}`}>
    <span>{text[controls.status]}</span>
    <time>{(controls.status === 'preview' ? 0 : frame.time * 1000).toFixed(controls.dt < 1e-5 ? 3 : 2)} ms</time>
  </div>
}

export function Header({ name, sim, controls, commands, dark }: {
  name: string, sim: Simulation, controls: Controls, commands: Commands, dark: boolean,
}) {
  const running = controls.status === 'running'
  const paused = controls.status === 'paused'
  const playLabel = running ? '暂停' : paused ? '继续' : '运行仿真'
  return <header className="topbar">
    <div className="brand">
      <img src={import.meta.env.BASE_URL + 'favicon.svg'} width="34" height="34" alt="" />
      <h1>电路模拟器</h1>
      <span>2.0</span>
    </div>
    <button className="project-button" onClick={commands.project} aria-label={`工程管理 · ${name}`}
      title={`${name} · 工程管理与示例电路 (Ctrl+O)`} aria-keyshortcuts="Control+O">
      <FolderOpen size={19} /><span>{name}</span><ChevronDown size={15} />
    </button>
    <IconButton label="保存工程" shortcut="Ctrl+S" className="save-button" onClick={commands.save}><Save /></IconButton>
    <div className="spacer" />
    <ClockDisplay sim={sim} controls={controls} />
    <button className="secondary analyze-button" aria-label="电路分析" onClick={commands.analysis}>
      <ChartNoAxesCombined size={18} /><span>分析</span>
    </button>
    <div className="run-controls">
      <button className={`primary play-button${running ? ' pause' : ''}`} onClick={commands.toggle}
        aria-label={playLabel} title={playLabel}>
        {running ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
        <span>{playLabel}</span>
      </button>
      <IconButton className="step-button" label="单步" onClick={commands.step} disabled={running}><StepForward /></IconButton>
      <IconButton label="停止仿真" onClick={sim.stop} disabled={!running && !paused}><Square /></IconButton>
    </div>
    <div className="topbar-more">
      <IconButton label={dark ? '切换为浅色' : '切换为深色'} onClick={commands.theme}>
        {dark ? <Sun /> : <Moon />}
      </IconButton>
      <IconButton label="使用帮助" shortcut="?" onClick={commands.help}><CircleHelp /></IconButton>
    </div>
    <IconButton label="更多选项" onClick={commands.more} className="mobile-more"><MoreHorizontal /></IconButton>
  </header>
}
