import { useState } from 'react'
import { Download, Play } from 'lucide-react'
import { displayName, tools } from '../editor/tools.ts'
import { useAnalysis } from '../hooks/useAnalysis.ts'
import { dcCSV, sweepCSV } from '../io/csv.ts'
import { download } from '../io/download.ts'
import type { Project } from '../io/projects.ts'
import type { DCResult, SweepConfig } from '../sim/analysis.ts'
import type { AnalysisJob } from '../sim/analysis.worker.ts'
import { isSource, ptToStr, type CircuitElement } from '../sim/model.ts'
import { format } from '../sim/units.ts'
import { BodeChart } from './BodeChart.tsx'
import { Modal } from './Modal.tsx'

function DCTables({ dc }: { dc: DCResult }) {
  return <>
    <p className="subtle">电容开路，电感短路。正弦、方波与三角波取偏置，其他源与开关取 0 秒状态。PWM 电路的周期平均值请用瞬态示波器测量。</p>
    <h3>节点电位</h3>
    <div className="result-table">
      <table>
        <thead><tr><th>节点</th><th>参考坐标</th><th>对地电压</th></tr></thead>
        <tbody>
          {dc.nodes.map((node, i) => <tr key={i}>
            <th>{node.name}</th><td>{ptToStr(node.point)}</td><td>{format(node.voltage, 'V', 5)}</td>
          </tr>)}
          <tr><th>GND</th><td>参考地</td><td>0 V</td></tr>
        </tbody>
      </table>
    </div>
    <h3>元件工作点</h3>
    <div className="result-table">
      <table>
        <thead><tr><th>元件</th><th>电压</th><th>电流</th><th>功率</th></tr></thead>
        <tbody>{dc.branches.map(b => <tr key={b.id}>
          <th>{b.name}<small>{tools[b.type].name}{b.on !== undefined ? b.on ? ' · 导通' : ' · 截止' : ''}</small></th>
          <td>{format(b.voltage, 'V', 4)}</td><td>{format(b.current, 'A', 4)}</td><td>{format(b.power, 'W', 4)}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <p className="subtle">工作点电流统一以起点 → 终点为正，功率为负表示供电。切换至示波器时，电压源显示向外提供的电流。</p>
  </>
}

function Results({ job, name }: { job: AnalysisJob, name: string }) {
  const result = useAnalysis(job)
  if (!result) return <p role="status">正在求解…</p>
  if ('error' in result) return <p role="alert" className="form-error">{result.error}</p>
  const input = job.elements.find(el => el.id === job.sweep?.input)
  const unit = input?.type === 'current' ? 'A' : 'V'
  const save = () => {
    if ('dc' in result) download(name + '-直流工作点', dcCSV(result.dc), 'csv')
    else download(name + '-交流扫频', sweepCSV(result.points, unit), 'csv')
  }
  return <div className="analysis-results">
    <div className="result-header">
      <h3>{'dc' in result ? '直流工作点' : `波特图 · ${result.points.length} 点`}</h3>
      <button className="secondary" onClick={save}><Download size={16} />导出 CSV</button>
    </div>
    {'dc' in result ? <DCTables dc={result.dc} /> : <>
      <BodeChart points={result.points} />
      <p className="subtle">拖动图中光标或按左右键读数。输入为 1 {unit} ∠0°，其他独立源小信号置零。
        {unit === 'A' ? '增益以 1 Ω 为参考。' : '增益以 1 V/V 为参考。'}二极管按工作点线性化。</p>
    </>}
  </div>
}

function initialSweep(elements: CircuitElement[], output: string): SweepConfig {
  const source = elements.find(isSource)
  return {
    input: source?.id ?? '',
    output: output || elements.find(e => e.type === 'terminal')?.id || elements[0]?.id || '',
    start: 1, end: 100000, pointsPerDecade: 40,
  }
}

function AnalysisPanel({ elements, name, output, ac }: Project & { output: string, ac: boolean }) {
  const [config, setConfig] = useState(() => initialSweep(elements, output))
  const [job, setJob] = useState<AnalysisJob | null>(() => ({ elements, sweep: ac ? config : undefined }))
  const [serial, setSerial] = useState(0)
  function edit(update: Partial<SweepConfig>) {
    setConfig(current => ({ ...current, ...update }))
    setJob(null)
  }
  if (ac && !config.input) return <p className="form-error" role="alert">请先添加独立电压源或电流源。</p>
  return <>
    {ac && <form className="sweep-form" onSubmit={e => {
      e.preventDefault()
      setJob({ elements, sweep: config })
      setSerial(v => v + 1)
    }}>
      <label className="field">输入源
        <select value={config.input} onChange={e => edit({ input: e.target.value })}>
          {elements.filter(isSource).map(el => <option key={el.id} value={el.id}>{displayName(el)}</option>)}
        </select>
      </label>
      <label className="field">输出电压
        <select value={config.output} onChange={e => edit({ output: e.target.value })}>
          {elements.map((el, i) => <option key={el.id} value={el.id}>{i + 1}. {displayName(el)}</option>)}
        </select>
      </label>
      <label className="field">起始频率 (Hz)
        <input type="number" required min="0.000001" step="any" defaultValue={config.start}
          onChange={e => edit({ start: e.target.valueAsNumber })} />
      </label>
      <label className="field">终止频率 (Hz)
        <input type="number" required min="0.000001" step="any" defaultValue={config.end}
          onChange={e => edit({ end: e.target.valueAsNumber })} />
      </label>
      <label className="field">点 / 十倍频程
        <select value={config.pointsPerDecade} onChange={e => edit({ pointsPerDecade: Number(e.target.value) })}>
          {[10, 20, 40, 80, 100].map(n => <option key={n}>{n}</option>)}
        </select>
      </label>
      <button className="primary"><Play size={16} />开始扫频</button>
    </form>}
    {job && <Results job={job} name={name} key={serial} />}
  </>
}

export function AnalysisDialog({ elements, name, output, close }: Project & { output: string, close: () => void }) {
  const [ac, setAC] = useState(false)
  return <Modal title="电路分析" close={close} className="analysis-dialog">
    <div className="modal-stack">
      <div className="tabs">
        <button aria-pressed={!ac} onClick={() => setAC(false)}>直流工作点</button>
        <button aria-pressed={ac} onClick={() => setAC(true)}>交流扫频</button>
      </div>
      <AnalysisPanel key={ac ? 'ac' : 'dc'} elements={elements} name={name} output={output} ac={ac} />
    </div>
  </Modal>
}
