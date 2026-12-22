import { useEffect, useRef, useState, type PointerEvent } from 'react'
import {
  bounds, distance, draftElement, grid, hitTest, inBox, nextName, reconnect, snap, toWorld, translate, zoomAt,
  type View,
} from '../editor/geometry.ts'
import { nextId, type CircuitElement, type ElementType, type Pin, type Point } from '../sim/model.ts'
import type { Editor } from './useEditor.ts'
import type { useViewport } from './useViewport.ts'

type Pointer = PointerEvent<SVGSVGElement>
type Gesture = {
  pointer: number
  screen: Point
  start: Point
} & (
  | { mode: 'pan', view: View }
  | { mode: 'box', ids: string[] }
  | { mode: 'move', ids: string[], target: string, pin?: Pin }
  | { mode: 'draw', name: string, type: ElementType }
  | { mode: 'probe' | 'delete', el: CircuitElement }
)
type Draft = { elements?: CircuitElement[], ghost?: CircuitElement, box?: ReturnType<typeof bounds> }

function local(e: Pointer) {
  const rect = e.currentTarget.getBoundingClientRect()
  return { x: e.clientX - rect.left, y: e.clientY - rect.top }
}

function pinchInfo(contacts: Map<number, Point>) {
  const [a, b] = contacts.values()
  return { center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, length: Math.max(1, distance(a, b)) }
}

/** 指针捕获期间只显示草稿。松开提交一次，Esc、系统取消或双指缩放丢弃草稿。 */
export function useDrawing(editor: Editor, viewport: ReturnType<typeof useViewport>) {
  const { view, setView } = viewport
  const { elements, tool, orthogonal, live } = editor
  const gesture = useRef<Gesture | null>(null)
  const contacts = useRef(new Map<number, Point>())
  const pinch = useRef<{ center: Point, length: number, view: View } | null>(null)
  const [draft, setDraft] = useState<Draft>({})

  function cancel() {
    gesture.current = null
    pinch.current = null
    contacts.current.clear()
    setDraft({})
  }

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' || (gesture.current && !['Shift', 'Control', 'Meta'].includes(e.key))) cancel()
    }
    window.addEventListener('keydown', key)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('blur', cancel)
    }
  }, [])

  function onPointerDown(e: Pointer) {
    if (e.button > 2) return
    const screen = local(e)
    contacts.current.set(e.pointerId, screen)
    e.currentTarget.setPointerCapture(e.pointerId)
    if (contacts.current.size > 1) {
      pinch.current = { ...pinchInfo(contacts.current), view }
      gesture.current = null
      setDraft({})
      return
    }
    const start = toWorld(screen, view)
    const base = { screen, start, pointer: e.pointerId }
    if (e.button > 0 || tool === 'pan') {
      gesture.current = { ...base, mode: 'pan', view }
      return
    }
    const radius = (e.pointerType === 'touch' ? 22 : 12) / view.scale
    if (!live && tool !== 'select' && tool !== 'move' && tool !== 'delete') {
      gesture.current = {
        ...base, start: snap(start, elements, radius), mode: 'draw', type: tool, name: nextName(tool, elements),
      }
      return
    }
    const target = (e.target as Element).closest('[data-element]')?.getAttribute('data-element')
    const byShape = target && elements.find(el => el.id === target)
    const shape = byShape ? { el: byShape, pin: undefined } : null
    // 直接点文字时以文字所属元件为准，避免触屏的扩大命中区选中相邻支路。
    const hit = shape && (e.target as Element).closest('text') ? shape : hitTest(start, elements, editor.ids, radius) || shape
    if (!hit) {
      if (tool === 'move' || live) gesture.current = { ...base, mode: 'pan', view }
      else if (tool === 'select') gesture.current = { ...base, mode: 'box', ids: e.shiftKey ? editor.ids : [] }
      return
    }
    const { el, pin } = hit
    if (live || tool === 'delete') {
      gesture.current = { ...base, mode: live ? 'probe' : 'delete', el }
      return
    }
    const selected = editor.ids.includes(el.id)
    if (e.shiftKey) {
      editor.select(selected ? editor.ids.filter(id => id !== el.id) : [...editor.ids, el.id])
      return
    }
    const ids = selected ? editor.ids : [el.id]
    if (!selected) editor.select(ids)
    gesture.current = { ...base, mode: 'move', ids, target: el.id, pin: ids.length === 1 ? pin : undefined }
  }

  function preview(g: Gesture, screen: Point, e: Pointer): Draft {
    const point = toWorld(screen, view)
    const radius = (e.pointerType === 'touch' ? 18 : 12) / view.scale
    const tap = distance(g.screen, screen) < 4
    switch (g.mode) {
      case 'box': return tap ? {} : { box: bounds([g.start, point]) }
      case 'move': {
        const dx = grid(point.x - g.start.x), dy = grid(point.y - g.start.y)
        if (tap || (!g.pin && !dx && !dy)) return {}
        const moved = elements.map(el => {
          if (!g.ids.includes(el.id)) return el
          if (g.pin) return reconnect(el, g.pin, snap(point, elements, radius, el.id), orthogonal)
          return translate(el, dx, dy)
        })
        return moved.some((el, i) => el !== elements[i]) ? { elements: moved } : {}
      }
      case 'draw': {
        let end = snap(point, elements, radius)
        if (tap && g.type !== 'wire') {
          const vertical = ['voltage', 'current', 'vcvs', 'vccs'].includes(g.type)
          end = { x: g.start.x + (vertical ? 0 : 100), y: g.start.y + (vertical ? 120 : 0) }
        }
        const ghost = draftElement(g.type, g.start, end, orthogonal, e.shiftKey, g.name)
        return ghost ? { ghost } : {}
      }
      default: return {}
    }
  }

  function onPointerMove(e: Pointer) {
    if (!contacts.current.has(e.pointerId)) return
    const screen = local(e)
    contacts.current.set(e.pointerId, screen)
    const origin = pinch.current
    if (origin && contacts.current.size >= 2) {
      const { center, length } = pinchInfo(contacts.current)
      const v = zoomAt(origin.view, origin.center, length / origin.length)
      setView({ ...v, x: v.x + center.x - origin.center.x, y: v.y + center.y - origin.center.y })
      return
    }
    const g = gesture.current
    if (!g || g.pointer !== e.pointerId) return
    if (g.mode === 'pan') {
      setView({ scale: g.view.scale, x: g.view.x + screen.x - g.screen.x, y: g.view.y + screen.y - g.screen.y })
    } else setDraft(preview(g, screen, e))
  }

  function onPointerUp(e: Pointer) {
    contacts.current.delete(e.pointerId)
    if (contacts.current.size < 2) pinch.current = null
    const g = gesture.current
    if (!g || g.pointer !== e.pointerId) return
    gesture.current = null
    setDraft({})
    const screen = local(e)
    const result = preview(g, screen, e)
    const tap = distance(g.screen, screen) < 4
    switch (g.mode) {
      case 'draw':
        if (result.ghost) {
          const el = { ...result.ghost, id: nextId() }
          editor.replace([...elements, el], [el.id])
        }
        break
      case 'box': {
        const point = toWorld(screen, view)
        const ids = tap ? [] : elements.filter(el => inBox(el, g.start, point)).map(el => el.id)
        editor.select([...new Set([...g.ids, ...ids])])
        break
      }
      case 'move':
        if (result.elements) editor.replace(result.elements, g.ids)
        else if (tap) editor.select([g.target])
        break
      case 'probe':
        if (tap) {
          editor.select([g.el.id])
          if (g.el.type === 'switch' && g.el.control === 'manual') editor.patch(g.el, { state: !g.el.state })
        }
        break
      case 'delete': if (tap) editor.remove([g.el.id]); break
    }
  }

  return { draft, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: cancel } }
}
