import { test } from 'node:test'
import assert from 'node:assert/strict'
import { WORKSPACE_KEY, listProjects, loadProject, saveProject, deleteProject, parseJSON } from './projects.ts'

const oldResistor = { id: 'r1', name: 'R1', type: 'resistor', p1: { x: 1, y: 2 }, p2: { x: 3, y: 4 }, value: 500 }
const project = { name: '老工程', elements: [oldResistor] }

function memory(value) {
  const data = new Map([['circuits_workspace', value]])
  return { getItem: key => data.get(key), setItem: (key, text) => data.set(key, text) }
}

test('旧时间戳索引可加载，新增、删除工程保留其他记录及未知字段', () => {
  const old = { '1682086687687': { ...project, extra: 12 } }
  const storage = memory(JSON.stringify(old))
  const original = loadProject(storage, '1682086687687')
  assert.deepEqual(original, { ...project, dropped: 0 })
  const id = saveProject(storage, { name: '新版', elements: original.elements })
  assert.equal(listProjects(storage).length, 2)
  deleteProject(storage, id)
  assert.deepEqual(JSON.parse(storage.getItem(WORKSPACE_KEY)), old)
})

test('旧元素数组支持 BOM 与字符串数值，拒绝错误结构，报告无效条目', () => {
  const { dropped, elements } = parseJSON('\uFEFF' + JSON.stringify([null, { ...oldResistor, value: '500' }]))
  assert.deepEqual(elements, [oldResistor])
  assert.equal(dropped, 1)
  assert.throws(() => parseJSON('{}'), /数组/)
  assert.throws(() => parseJSON('[{}]'), /没有可识别/)
  assert.throws(() => parseJSON('['), /JSON/)
})

test('工程索引损坏或超额时不丢失原数据', () => {
  const broken = memory('not json')
  assert.throws(() => saveProject(broken, project), /损坏/)
  assert.equal(broken.getItem(WORKSPACE_KEY), 'not json')
  const full = memory('{}')
  full.setItem = () => { throw new Error('quota') }
  assert.throws(() => saveProject(full, project), /存储/)
  assert.equal(listProjects(full).length, 0)
})
