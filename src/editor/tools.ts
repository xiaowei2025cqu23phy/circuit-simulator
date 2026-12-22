import type { CircuitElement, ElementType } from '../sim/model.ts'

export type Tool = ElementType | 'select' | 'move' | 'pan' | 'delete'
export const tools: Record<Tool, { name: string, key: string, help: string, prefix?: string }> = {
  select: { name: '选择', key: 'Q', help: '点击探测，拖拽移动元件或框选，按住 Shift 加选' },
  move: { name: '移动', key: 'M', help: '拖拽元件或端点重连，拖拽空白处平移' },
  pan: { name: '平移', key: 'H', help: '拖动画布平移，滚轮或双指缩放' },
  delete: { name: '删除', key: 'X', help: '点击删除元件' },
  wire: { name: '导线', key: 'W', help: '拖拽布线，交叉自动连接，按住 Shift 改变折弯方向' },
  terminal: { name: '接线端子', key: 'T', help: '点击放置，同名端子或标签自动连接', prefix: 'T' },
  label: { name: '网络标签', key: 'N', help: '点击放置，同名网络相连，GND 和 0V 接地' },
  ground: { name: '接地', key: 'G', help: '点击放置，提供电路的零电位参考' },
  resistor: { name: '电阻', key: 'R', help: '拖拽放置，默认 1 kΩ', prefix: 'R' },
  capacitor: { name: '电容', key: 'C', help: '拖拽放置，默认 1 µF', prefix: 'C' },
  inductor: { name: '电感', key: 'L', help: '拖拽放置，默认 1 mH', prefix: 'L' },
  diode: { name: '二极管', key: 'D', help: '从阳极向阴极拖拽，正向压降 0.7 V', prefix: 'D' },
  switch: { name: '开关', key: 'S', help: '拖拽放置，运行时点击手动开关切换通断', prefix: 'SW' },
  voltage: { name: '电压源', key: 'V', help: '从正极向负极拖拽，可设置七种激励波形', prefix: 'V' },
  current: { name: '电流源', key: 'I', help: '沿正电流方向拖拽，可设置七种激励波形', prefix: 'I' },
  vcvs: { name: '压控电压源', key: 'E', help: 'VCVS 拖出正负输出端，可重连 C+ 和 C− 控制端', prefix: 'E' },
  vccs: { name: '压控电流源', key: 'J', help: 'VCCS 沿电流方向拖拽，可重连 C+ 和 C− 控制端', prefix: 'G' },
}
export const library: { title: string, items: ElementType[] }[] = [
  { title: '基础元件', items: ['resistor', 'capacitor', 'inductor', 'diode', 'switch'] },
  { title: '独立源与受控源', items: ['voltage', 'current', 'vcvs', 'vccs'] },
  { title: '连接与标记', items: ['wire', 'ground', 'terminal', 'label'] },
]

export const toolKeys = new Map((Object.keys(tools) as Tool[]).map(t => [tools[t].key.toLowerCase(), t]))

export function displayName(el: CircuitElement) {
  return (el.type === 'label' ? el.value : el.name) || tools[el.type].name
}

export function searchLibrary(text: string) {
  const query = text.toLowerCase().trim()
  return library.map(group => ({
    ...group,
    items: group.items.filter(t => [t, tools[t].name, tools[t].key, tools[t].prefix || '']
      .some(name => name.toLowerCase().includes(query))),
  })).filter(group => group.items.length)
}
