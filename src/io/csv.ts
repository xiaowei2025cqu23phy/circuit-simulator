import type { DCResult, SweepPoint } from '../sim/analysis.ts'

type Cell = string | number | null

function escapeCell(value: Cell) {
  if (value === null) return ''
  if (typeof value === 'number') return String(value)
  // 包含用户可编辑的元件名称，防止表格软件把文本解释成公式。
  const safe = /^\s*[=+\-@]/.test(value) ? "'" + value : value
  return /[,"\r\n]/.test(safe) ? '"' + safe.replaceAll('"', '""') + '"' : safe
}

export function csvLine(cells: Cell[]) {
  return cells.map(escapeCell).join(',') + '\r\n'
}

export function dcCSV(result: DCResult) {
  let data = csvLine(['类型', '名称', '参考点', '电压_V', '电流_A', '吸收功率_W'])
  for (const node of result.nodes) {
    data += csvLine(['节点', node.name, `${node.point.x},${node.point.y}`, node.voltage, null, null])
  }
  data += csvLine(['节点', 'GND', '参考地', 0, null, null])
  for (const branch of result.branches) {
    data += csvLine([branch.type, branch.name, branch.id, branch.voltage, branch.current, branch.power])
  }
  return data
}

export function sweepCSV(points: SweepPoint[], inputUnit: 'V' | 'A') {
  const header = csvLine(['频率_Hz', `幅值_V/${inputUnit}`, '增益_dB', '相位_deg'])
  return header + points.map(p => csvLine([p.frequency, p.magnitude, p.db, p.phase])).join('')
}
