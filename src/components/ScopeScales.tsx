import { useState } from 'react'
import { Modal } from './Modal.tsx'

const spans = [0.5, 1, 2, 5, 10, 20, 40, 50, 100, 200]
const zooms = [0.2, 0.5, 1, 1.5, 2, 3, 4, 5]

export function ScopeScales({ span, zoom, setSpan, setZoom }: {
  span: number, zoom: number, setSpan: (v: number) => void, setZoom: (v: number) => void,
}) {
  const [custom, setCustom] = useState(false)
  const close = () => setCustom(false)

  return <>
    <div className="scope-scales">
      <label><span>时基</span>
        <select value={span} aria-label="时基"
          onChange={e => e.target.value === 'custom' ? setCustom(true) : setSpan(Number(e.target.value))}>
          {!spans.includes(span) && <option value={span}>{span} ms</option>}
          {spans.map(ms => <option value={ms} key={ms}>{ms} ms</option>)}
          <option value="custom">自定义</option>
        </select>
      </label>
      <label><span>幅度</span>
        <select value={zoom} aria-label="Y 轴幅度"
          onChange={e => e.target.value === 'custom' ? setCustom(true) : setZoom(Number(e.target.value))}>
          {!zooms.includes(zoom) && <option value={zoom}>{zoom}×</option>}
          {zooms.map(y => <option value={y} key={y}>{y}×</option>)}
          <option value="custom">自定义</option>
        </select>
      </label>
    </div>
    {custom && <Modal title="示波器量程" close={close}>
      <form className="modal-stack" onSubmit={e => {
        e.preventDefault()
        const values = new FormData(e.currentTarget)
        setSpan(Number(values.get('span')))
        setZoom(Number(values.get('zoom')))
        close()
      }}>
        <label className="field">时间窗口 (ms)
          <input required type="number" name="span" min="0.5" max="200" step="0.1" defaultValue={span} />
        </label>
        <label className="field">纵轴缩放倍数
          <input required type="number" name="zoom" min="0.2" max="5" step="0.1" defaultValue={zoom} />
        </label>
        <p className="subtle">时基范围 0.5–200 ms，幅度范围 0.2–5 倍。调整量程不会改变采样步长。</p>
        <button className="primary">应用量程</button>
      </form>
    </Modal>}
  </>
}
