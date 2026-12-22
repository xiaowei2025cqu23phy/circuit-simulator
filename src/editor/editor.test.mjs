import { test } from 'node:test'
import assert from 'node:assert/strict'
import { commit, initialHistory, travel } from './history.ts'
import {
  draftElement, duplicate, fitView, hitTest, inBox, reconnect, rotate, snap, toWorld, translate, zoomAt,
} from './geometry.ts'
import { searchLibrary } from './tools.ts'

const start = { x: 20, y: 40 }, end = { x: 120, y: 140 }
const wire = { ...draftElement('wire', start, end, true, false, ''), id: 'w' }
const source = { ...draftElement('vcvs', end, { x: 120, y: 260 }, true, false, 'E1'), id: 'e' }

test('正交拖拽保留目标端点，Shift 换向，自由布线不插入拐点', () => {
  assert.deepEqual(wire.p2, end)
  assert.deepEqual(wire.bend, { x: 120, y: 40 })
  assert.deepEqual(draftElement('wire', start, end, true, true, '').bend, { x: 20, y: 140 })
  assert.equal(draftElement('wire', start, end, false, true, '').bend, undefined)
  assert.equal(draftElement('wire', start, start, true, false, ''), null)
})

test('重连后保持原正交方向，直线消除拐点且阻止端点重合', () => {
  const changed = reconnect(wire, 'p2', { x: 160, y: 180 }, true)
  assert.deepEqual(changed.bend, { x: 160, y: 40 })
  assert.equal(reconnect(changed, 'p2', { x: 160, y: 40 }, true).bend, undefined)
  assert.equal(reconnect(changed, 'p2', start, true), changed)
})

test('受控源四脚均可吸附和重连，选中元件的共用端点优先', () => {
  const elements = [wire, source]
  assert.deepEqual(source.cp, { x: 40, y: 140 })
  assert.equal(hitTest(end, elements, ['w'], 12).pin, 'p2')
  assert.equal(hitTest(end, elements, ['e'], 12).pin, 'p1')
  assert.equal(hitTest(source.cn, elements, [], 10).pin, 'cn')
  assert.deepEqual(snap({ x: 43, y: 149 }, elements, 12), source.cp)
  const next = reconnect(source, 'cp', start, true)
  assert.deepEqual(next.cp, start)
  assert.deepEqual(next.cn, source.cn)
})

test('短距离拖放的压控源保持指定步长和四个端点', () => {
  const short = draftElement('vccs', start, { x: 60, y: 40 }, true, false, 'G1')
  assert.deepEqual(short.p1, start)
  assert.deepEqual(short.p2, { x: 60, y: 40 })
  assert.deepEqual(short.cp, { x: 20, y: 120 })
  assert.deepEqual(short.cn, { x: 60, y: 120 })
})

test('框选、成组旋转及平移覆盖控制端和拐点，原对象保持不变', () => {
  const elements = [wire, source]
  assert.ok(inBox(wire, end, start))
  assert.ok(!inBox(source, start, end))
  let rotated = elements
  for (let n = 0; n < 4; n++) rotated = rotate(rotated, ['w', 'e'])
  assert.deepEqual(rotated, elements)
  assert.deepEqual(translate(source, 20, -20).cp, { x: 60, y: 120 })
  assert.deepEqual(translate(wire, 20, -20).bend, { x: 140, y: 20 })
  assert.deepEqual(source.cp, { x: 40, y: 140 })
})

test('多选复制分配唯一标识、保留相对连线并递增器件名称', () => {
  const items = [wire, source]
  const copies = duplicate(items, items, 40)
  assert.equal(new Set([...items, ...copies].map(el => el.id)).size, 4)
  assert.deepEqual(copies[0].p2, copies[1].p1)
  assert.equal(copies[1].name, 'E2')
})

test('历史按输入分组，撤销后新编辑丢弃未来，最多 60 个撤销点', () => {
  let state = initialHistory(1)
  state = commit(commit(state, 2, 'name'), 3, 'name')
  assert.equal(state.past.length, 1)
  state = travel(state, 'undo')
  assert.equal(state.current, 1)
  assert.equal(travel(state, 'redo').current, 3)
  state = commit(state, 4)
  assert.equal(state.future.length, 0)
  for (let i = 5; i <= 100; i++) state = commit(state, i)
  assert.equal(state.past.length, 60)
})

test('自适应视图包含元件，以光标为中心缩放保持世界坐标', () => {
  const view = fitView([source, wire], 390, 300)
  const point = { x: 110, y: 179 }
  const before = toWorld(point, view)
  const after = toWorld(point, zoomAt(view, point, 1.2))
  assert.ok(Math.abs(before.x - after.x) < 1e-10 && Math.abs(before.y - after.y) < 1e-10)
  assert.ok(view.x + start.x * view.scale > 0 && view.y + source.p2.y * view.scale < 300)
})

test('元件库按中文、英文及符号搜索', () => {
  assert.deepEqual(searchLibrary('vCcS')[0].items, ['vccs'])
  assert.deepEqual(searchLibrary('电阻')[0].items, ['resistor'])
  assert.equal(searchLibrary('绝对不存在').length, 0)
})
