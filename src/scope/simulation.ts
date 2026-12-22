import { type CircuitElement, isDevice, isSource, ptToStr } from '../sim/model.ts'
import { DEFAULT_DT } from '../sim/mna.ts'
import { compileCircuit, readProbe, stepEngine, updateDevice, type Engine } from '../sim/transient.ts'
import { Trace, type Probes, type Probe, type Channel } from './traces.ts'

export type Status = 'idle' | 'preview' | 'running' | 'paused'
export interface Controls {
  status: Status
  probes: Probes
  dt: number
  speed: number
  error: string
}
export interface Frame {
  steps: number
  time: number
  nodes: Record<string, number>
  switches: Record<string, boolean>
}

export function defaultProbes(elements: CircuitElement[]): Probes {
  const source = elements.find(isSource) || elements.find(isDevice) || elements[0]
  const output = elements.find(el => el.type === 'terminal' || el.type === 'label')
  // PWM 变换器的输入一般是恒压源，优先显示能区分连续与断续导通的电感电流。
  const inductor = elements.some(el => el.type === 'switch' && el.control === 'pwm')
    && elements.find(el => el.type === 'inductor')
  return [
    inductor ? { id: inductor.id, signal: 'i' } : { id: source?.id || '', signal: 'v' },
    { id: output?.id || source?.id || '', signal: output || !source || !isDevice(source) ? 'v' : 'i' },
  ]
}

/** 纯仿真控制器。求解、采样与界面发布分离，不依赖 React、DOM 或动画时钟。 */
export class Simulation {
  private engine: Engine | null = null
  private elements: CircuitElement[]
  private listeners = new Set<() => void>()
  private sample = { t: 0, v: 0, i: 0 }
  private controls: Controls
  private frame: Frame = { steps: 0, time: 0, nodes: {}, switches: {} }
  traces: [Trace, Trace] = [new Trace(DEFAULT_DT), new Trace(DEFAULT_DT)]

  constructor(elements: CircuitElement[]) {
    this.elements = elements
    this.controls = { status: 'idle', dt: DEFAULT_DT, speed: 1, probes: defaultProbes(elements), error: '' }
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  getControls = () => this.controls
  getFrame = () => this.frame

  private notify(changes?: Partial<Controls>) {
    if (changes) this.controls = { ...this.controls, ...changes }
    for (const listener of this.listeners) listener()
  }

  private publish(changes?: Partial<Controls>) {
    const eng = this.engine
    this.frame = {
      steps: eng?.steps ?? 0,
      time: eng && eng.steps ? (eng.steps - 1) * eng.dt : 0,
      nodes: eng ? Object.fromEntries(eng.nodePoints.map((p, i) => [ptToStr(p), eng.x[i]])) : {},
      switches: { ...eng?.switchStates },
    }
    this.notify(changes)
  }

  private reset() {
    this.engine = null
    this.traces[0].clear()
    this.traces[1].clear()
  }

  stop = () => {
    this.reset()
    this.publish({ status: 'idle', error: '' })
  }

  private fail(error: unknown) {
    this.reset()
    this.publish({ status: 'idle', error: error instanceof Error ? error.message : '仿真失败，请检查电路。' })
  }

  dismissError = () => this.notify({ error: '' })

  read(id: string) {
    return this.engine?.steps ? readProbe(this.engine, id) : null
  }

  private record(eng: Engine, ch: Channel) {
    const { id } = this.controls.probes[ch]
    if (id) this.traces[ch].append(eng.steps - 1, readProbe(eng, id, this.sample))
  }

  private run(eng: Engine, count: number, outOfTime?: () => boolean) {
    for (let i = 0; i < count; i++) {
      stepEngine(eng)
      this.record(eng, 0)
      this.record(eng, 1)
      if (outOfTime?.()) break
    }
  }

  /** 仅内置示例自动生成首段预览。真实运行一律从 t=0 和零储能开始。 */
  start = (status: 'running' | 'paused' | 'preview' = 'running') => {
    this.reset()
    try {
      this.engine = compileCircuit(this.elements, this.controls.dt)
      const steps = status === 'preview' ? Math.round(0.04 / this.engine.dt) + 1 : 1
      this.run(this.engine, steps)
      this.publish({ status, error: '' })
    } catch (error) {
      this.fail(error)
    }
  }

  toggle = () => {
    if (this.controls.status === 'running') this.publish({ status: 'paused' })
    else if (this.controls.status === 'paused') this.notify({ status: 'running' })
    else this.start()
  }

  step = () => {
    if (this.controls.status !== 'paused' || !this.engine) return this.start('paused')
    try {
      this.run(this.engine, 1)
      this.publish()
    } catch (error) {
      this.fail(error)
    }
  }

  advance(count: number, publish = true, outOfTime?: () => boolean) {
    if (this.controls.status !== 'running' || !this.engine) return
    try {
      this.run(this.engine, count, outOfTime)
      if (publish) this.publish()
    } catch (error) {
      this.fail(error)
    }
  }

  setSpeed = (speed: number) => this.notify({ speed })

  setDt = (dt: number) => {
    if (dt === this.controls.dt) return
    this.controls = { ...this.controls, dt }
    this.traces = [new Trace(dt), new Trace(dt)]
    const { status } = this.controls
    if (status === 'idle') this.stop()
    else this.start(status)
  }

  setProbe = (ch: Channel, probe: Probe) => {
    const probes: Probes = [...this.controls.probes]
    const changed = probes[ch].id !== probe.id
    probes[ch] = probe
    this.controls = { ...this.controls, probes }
    if (changed) {
      if (this.controls.status === 'preview') return this.start('preview')
      this.traces[ch].clear()
      if (this.engine?.steps) this.record(this.engine, ch)
    }
    this.publish()
  }

  /** 结构编辑停止求解；参数编辑在运行中保留时间与储能，变更网络连接则重新编译。 */
  edit(elements: CircuitElement[], changed?: CircuitElement) {
    this.elements = elements
    const { status, probes } = this.controls
    if (changed && this.engine && (status === 'paused' || status === 'running')) {
      if (!updateDevice(this.engine, changed)) this.start(status)
      else this.publish()
      return
    }
    const defaults = defaultProbes(elements)
    const keep = (ch: Channel) => elements.some(e => e.id === probes[ch].id) ? probes[ch] : defaults[ch]
    this.controls = { ...this.controls, probes: [keep(0), keep(1)] }
    this.stop()
  }

  load(elements: CircuitElement[], preview: boolean) {
    this.elements = elements
    this.controls = { ...this.controls, probes: defaultProbes(elements) }
    if (preview) this.start('preview')
    else this.stop()
  }
}
