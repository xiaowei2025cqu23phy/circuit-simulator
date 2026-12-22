import { useRef, useState } from 'react'
import type { Project } from '../io/projects.ts'
import { duplicate, rotate, translate, GRID } from '../editor/geometry.ts'
import type { Tool } from '../editor/tools.ts'
import { isDevice, type CircuitElement, type Properties } from '../sim/model.ts'
import { sanitizeElement } from '../sim/sanitize.ts'
import type { Simulation } from '../scope/simulation.ts'
import { useHistory } from './useHistory.ts'

export type Editor = ReturnType<typeof useEditor>

export function useEditor(initial: Project, sim: Simulation, notify: (message: string) => void) {
  const history = useHistory(initial)
  const { elements, name } = history.current
  const [tool, setTool] = useState<Tool>('select')
  const [ids, setIds] = useState<string[]>(() => initial.elements.length ? [sim.getControls().probes[0].id] : [])
  const [orthogonal, setOrthogonal] = useState(true)
  const [showNodes, setShowNodes] = useState(true)
  const [viewKey, setViewKey] = useState(0)
  const clipboard = useRef<{ items: CircuitElement[], offset: number }>({ items: [], offset: 0 })

  const selection = elements.filter(el => ids.includes(el.id))
  const selected = selection.length === 1 ? selection[0] : null
  const { status } = sim.getControls()
  const live = status === 'running' || status === 'paused'

  const select = (next: string[]) => {
    setIds(next)
    if (next.length === 1) {
      const el = elements.find(item => item.id === next[0])
      const probe = sim.getControls().probes[0]
      if (probe.id !== next[0]) {
        sim.setProbe(0, { id: next[0], signal: el && isDevice(el) ? probe.signal : 'v' })
      }
    }
  }

  function canEditLayout() {
    if (live) notify('停止仿真后可编辑接线')
    return !live
  }

  function chooseTool(next: Tool) {
    if (!['select', 'pan'].includes(next) && !canEditLayout()) return
    setTool(next)
    if (!['select', 'move', 'pan'].includes(next)) setIds([])
  }

  function replace(next: CircuitElement[], selectionIds: string[]) {
    if (next === elements) return
    history.push({ name, elements: next })
    sim.edit(next)
    setIds(selectionIds)
    if (selectionIds.length === 1) sim.setProbe(0, { id: selectionIds[0], signal: 'v' })
  }

  function restore(project: Project, preview = false) {
    sim.load(project.elements, preview)
    setIds(preview ? [sim.getControls().probes[0].id] : [])
    setTool('select')
    setViewKey(v => v + 1)
  }

  function load(project: Project, preview = false) {
    history.push(project)
    restore(project, preview)
  }

  function rename(title: string) {
    if (title !== name) history.push({ elements, name: title })
  }

  function go(direction: 'undo' | 'redo') {
    const next = history.go(direction)
    if (!next) return
    if (next.name !== name || !next.elements.length || !elements.length) restore(next)
    else {
      setIds([])
      sim.edit(next.elements)
    }
  }

  function patch(el: CircuitElement, props: Properties, group?: string) {
    const updated = sanitizeElement({ ...el, ...props })
    if (!updated) return
    const current = elements.map(item => item.id === el.id ? updated : item)
    history.push({ name, elements: current }, group && el.id + '/' + group)
    sim.edit(current, updated)
  }

  function update(props: Properties, group?: string) {
    if (selected) patch(selected, props, group)
  }

  function remove(target = ids) {
    if (!target.length || !canEditLayout()) return
    replace(elements.filter(el => !target.includes(el.id)), [])
    notify(`已删除 ${target.length} 个元件`)
  }

  function copy() {
    if (!selection.length) return notify('请先选择元件')
    clipboard.current = { items: selection, offset: 0 }
    notify(`已复制 ${selection.length} 个元件`)
  }

  function paste(asDuplicate = false) {
    if (!canEditLayout()) return
    const items = asDuplicate ? selection : clipboard.current.items
    if (!items.length) return notify(asDuplicate ? '请先选择元件' : '请先复制元件')
    const offset = 2 * GRID
    if (!asDuplicate) clipboard.current.offset += offset
    const added = duplicate(items, elements, asDuplicate ? offset : clipboard.current.offset)
    replace([...elements, ...added], added.map(el => el.id))
    setTool('select')
    notify(`已添加 ${added.length} 个副本`)
  }

  function move(dx: number, dy: number) {
    if (!selection.length || !canEditLayout()) return
    replace(elements.map(el => ids.includes(el.id) ? translate(el, dx, dy) : el), ids)
  }

  function turn() {
    if (!selection.length || !canEditLayout()) return
    if (selection.length === 1 && !isDevice(selection[0]) && selection[0].type !== 'wire') return
    replace(rotate(elements, ids), ids)
  }

  return {
    elements, name, ids, select, selection, selected, tool, chooseTool, replace, load, rename, turn, move,
    canUndo: history.canUndo, canRedo: history.canRedo, undo: () => go('undo'), redo: () => go('redo'),
    orthogonal, toggleOrthogonal: () => setOrthogonal(v => !v), live, showNodes,
    toggleNodes: () => setShowNodes(v => !v), viewKey, copy, paste, patch, update, remove,
    endGroup: history.endGroup, fit: () => setViewKey(v => v + 1),
  }
}
