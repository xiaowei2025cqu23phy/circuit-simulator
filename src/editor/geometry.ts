import {
  clamp, isControlled, isDevice, nextId, pins, pointsOf, wireSegments,
  type CircuitElement, type ElementType, type Pin, type Point,
} from '../sim/model.ts'
import { sanitizeElement } from '../sim/sanitize.ts'
import { tools } from './tools.ts'

export const GRID = 20
export type View = Point & { scale: number }
export const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)
export const grid = (n: number) => Math.round(n / GRID) * GRID
export const toWorld = (p: Point, view: View) => ({ x: (p.x - view.x) / view.scale, y: (p.y - view.y) / view.scale })

export function zoomAt(view: View, point: Point, factor: number): View {
  const scale = clamp(view.scale * factor, 0.15, 4)
  const world = toWorld(point, view)
  return { scale, x: point.x - world.x * scale, y: point.y - world.y * scale }
}

export function bounds(points: Point[]) {
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
  for (const { x, y } of points) {
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }
  return { left, top, right, bottom, width: right - left, height: bottom - top }
}

export function fitView(elements: CircuitElement[], width: number, height: number): View {
  if (!elements.length) return { x: width / 2, y: height / 2, scale: 1 }
  const box = bounds(elements.flatMap(pointsOf))
  const scale = Math.min(width / (box.width + 172), height / (box.height + 136), 2.15)
  return {
    scale, x: width / 2 - scale * (box.left + box.right) / 2,
    y: height / 2 - scale * (box.top + box.bottom) / 2,
  }
}

export function snap(point: Point, elements: CircuitElement[], radius: number, exclude?: string) {
  let best: Point | undefined
  for (const el of elements) {
    if (el.id === exclude) continue
    for (const candidate of pointsOf(el)) {
      const d = distance(point, candidate)
      if (d < radius) {
        radius = d
        best = candidate
      }
    }
  }
  return best || { x: grid(point.x), y: grid(point.y) }
}

export function wireBend(start: Point, end: Point, verticalFirst = false) {
  if (start.x === end.x || start.y === end.y) return undefined
  return verticalFirst ? { x: start.x, y: end.y } : { x: end.x, y: start.y }
}

function segmentDistance(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x, dy = b.y - a.y
  if (!dx && !dy) return distance(p, a)
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy), 0, 1)
  return distance(p, { x: a.x + t * dx, y: a.y + t * dy })
}

export function hitTest(point: Point, elements: CircuitElement[], selected: string[], radius: number) {
  let best: { el: CircuitElement, pin?: Pin } | null = null
  let score = Infinity
  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i]
    const marker = !isDevice(el) && el.type !== 'wire'
    let pin: Pin | undefined
    let d = Infinity
    for (const key of pins) {
      const p = el[key]
      if (p && distance(point, p) < d) {
        d = distance(point, p)
        pin = key
      }
    }
    if (!marker && el.p2) {
      const ds = el.type === 'wire' ? Math.min(...wireSegments(el).map(([a, b]) => segmentDistance(point, a, b)))
        : segmentDistance(point, el.p1, el.p2)
      if (d > Math.min(radius, distance(el.p1, el.p2) * 0.32)) {
        d = ds
        pin = undefined
      }
    } else {
      if (el.type === 'ground') d = Math.min(d, distance(point, { x: el.p1.x, y: el.p1.y + 14 }))
      pin = undefined
    }
    if (d > radius) continue
    // 共用端点时优先已选元件，否则优先端子，保证能选中接在线上的探测点。
    const priority = selected.includes(el.id) ? 2 : marker ? 1 : 0
    const rank = d - radius * priority
    if (rank < score) {
      best = { el, pin }
      score = rank
    }
  }
  return best
}

export function inBox(el: CircuitElement, a: Point, b: Point) {
  const box = bounds([a, b])
  return pointsOf(el).every(p => p.x >= box.left && p.x <= box.right && p.y >= box.top && p.y <= box.bottom)
}

function transform(el: CircuitElement, fn: (p: Point) => Point) {
  const copy = { ...el }
  for (const key of [...pins, 'bend'] as const) {
    if (el[key]) copy[key] = fn(el[key])
  }
  return copy
}

export function translate(el: CircuitElement, dx: number, dy: number) {
  if (!dx && !dy) return el
  return transform(el, p => ({ x: p.x + dx, y: p.y + dy }))
}

export function rotate(elements: CircuitElement[], ids: string[]) {
  const selected = elements.filter(el => ids.includes(el.id))
  if (!selected.length) return elements
  const { left, right, top, bottom } = bounds(selected.flatMap(pointsOf))
  const x = (left + right) / 2, y = (top + bottom) / 2
  return elements.map(el => ids.includes(el.id) ? transform(el, p => ({
    x: Math.round(x + y - p.y), y: Math.round(y - x + p.x),
  })) : el)
}

export function reconnect(el: CircuitElement, pin: Pin, point: Point, orthogonal: boolean) {
  if (!el.p2 || !el[pin] || !distance(point, el[pin])) return el
  const other = pin === 'p1' ? el.p2 : el.p1
  if ((pin === 'p1' || pin === 'p2') && !distance(other, point)) return el
  const next = { ...el, [pin]: point }
  if (next.type === 'wire') {
    const verticalFirst = el.bend ? el.bend.x === el.p1.x : el.p1.x === el.p2.x
    next.bend = orthogonal ? wireBend(next.p1, next.p2, verticalFirst) : undefined
  }
  return next
}

export function nextName(type: ElementType, elements: CircuitElement[]) {
  const prefix = tools[type].prefix
  if (!prefix) return ''
  const names = new Set(elements.map(el => el.name))
  let n = 1
  while (names.has(prefix + n)) n++
  return prefix + n
}

/** 拖拽决定器件方向。导线保留终点的两个坐标，仅在连接路径上加入直角。 */
export function draftElement(
  type: ElementType, p1: Point, end: Point, orthogonal: boolean, verticalFirst: boolean, name: string,
) {
  const dx = end.x - p1.x, dy = end.y - p1.y
  const horizontal = Math.abs(dx) > Math.abs(dy)
  let p2 = end
  if (type !== 'wire' && orthogonal) p2 = horizontal ? { x: end.x, y: p1.y } : { x: p1.x, y: end.y }
  const bend = orthogonal ? wireBend(p1, p2, verticalFirst) : undefined
  const el = sanitizeElement({
    type, p1, p2, bend, id: 'draft', name,
    cp: { x: p1.x - (horizontal ? 0 : 80), y: p1.y + (horizontal ? 80 : 0) },
    cn: { x: p2.x - (horizontal ? 0 : 80), y: p2.y + (horizontal ? 80 : 0) },
  })
  if (el && isControlled(el) && distance(el.p1, el.p2) < 60) return null
  return el
}

export function duplicate(items: CircuitElement[], elements: CircuitElement[], offset: number) {
  const copies: CircuitElement[] = []
  for (const item of items) {
    const el = translate(item, offset, offset)
    const name = isDevice(item) ? nextName(item.type, [...elements, ...copies]) : item.name
    copies.push({ ...el, name, id: nextId() })
  }
  return copies
}
