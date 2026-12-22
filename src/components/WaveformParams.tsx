import { memo, useMemo } from 'react'
import { waves, type Excitation, type Source, type Wave } from '../sim/model.ts'
import { format, units } from '../sim/units.ts'
import { previewWave } from '../editor/waveform.ts'
import type { Editor } from '../hooks/useEditor.ts'
import { NumberField } from './Fields.tsx'
import { WaveMark } from './Symbols.tsx'

const names: Record<Wave, string> = {
  DC: '直流', AC: '正弦', STEP: '阶跃', SQUARE: '方波', TRIANGLE: '三角', PULSE: '脉冲', EXP: '指数',
}

export const WavePreview = memo(function WavePreview({ el }: { el: Source }) {
  const { path, zero, pp, span, warning } = useMemo(() => previewWave(el), [el])
  return (
    <div>
      <div className="wave-preview">
        <svg viewBox="0 0 320 64" preserveAspectRatio="none" role="img" aria-label="激励波形预览">
          <path d={`M0 ${zero}H320`} stroke="currentColor" strokeDasharray="4 4" opacity=".4" />
          <path d={path} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <div><span>峰峰值 {format(pp, units[el.type])}</span><span>{format(span, 's')}</span></div>
      </div>
      {warning && <p role="alert" className="form-error">{warning}</p>}
    </div>
  )
})

export function WaveformParams({ el, update }: { el: Source, update: Editor['update'] }) {
  const wave = el.waveType || 'DC'
  const u = units[el.type]
  function field(key: Exclude<keyof Excitation, 'waveType'>, label: string, unit?: string, min?: number, max?: number) {
    return <NumberField key={key} label={label} unit={unit} value={el[key] ?? 0}
      min={min} max={max} onChange={v => update({ [key]: v }, key)} />
  }
  const dual = wave === 'PULSE' || wave === 'EXP'
  return <>
    <fieldset className="wave-options">
      <legend>激励波形</legend>
      <div>
        {waves.map(type => <button key={type} type="button" title={`${names[type]} ${type}`}
          aria-pressed={wave === type} onClick={() => update({ waveType: type })}>
          <svg viewBox="-12 -7 24 14" width="23" height="14" strokeWidth="1.6" aria-hidden="true"><WaveMark type={type} /></svg>
          {names[type]}
        </button>)}
      </div>
    </fieldset>
    <WavePreview el={el} />
    <div className="fields-grid">
      {!dual && field('value', wave === 'DC' ? '直流值' : '幅值', u)}
      {field('offset', '偏置', u)}
      {['SQUARE', 'TRIANGLE', 'AC'].includes(wave) && field('freq', '频率', 'Hz', 1e-3, 1e9)}
      {wave === 'STEP' && field('stepTime', '阶跃时刻', 's', 0)}
      {wave === 'AC' && field('phase', '初相位', '°', -360, 360)}
      {wave === 'SQUARE' && field('duty', '占空比', '%', 0, 100)}
      {dual && field('v1', '起始值', u)}
      {dual && field('v2', '目标值', u)}
      {wave === 'PULSE' && <>
        {field('td', '延迟', 's')}
        {field('tr', '上升时间', 's', 1e-12)}
        {field('tf', '下降时间', 's', 1e-12)}
        {field('pw', '脉宽', 's', 1e-12)}
        {field('per', '周期', 's', 1e-12)}
      </>}
      {wave === 'EXP' && <>
        {field('td1', '延迟 1', 's')}
        {field('td2', '延迟 2', 's')}
        {field('tau1', '时间常数 1', 's', 1e-12)}
        {field('tau2', '时间常数 2', 's', 1e-12)}
      </>}
    </div>
  </>
}
