import type { CircuitElement } from '../sim/model.ts'
import { sanitizeElements } from '../sim/sanitize.ts'

export const WORKSPACE_KEY = 'circuits_workspace'
export interface Project {
  name: string
  elements: CircuitElement[]
}

export function parseElements(raw: unknown) {
  if (!Array.isArray(raw)) throw new Error('需要一个 JSON 元件数组。')
  const result = sanitizeElements(raw)
  if (raw.length && !result.elements.length) throw new Error('没有可识别的元件，请检查类型和端点坐标。')
  return result
}

export function parseJSON(text: string) {
  let raw: unknown
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('JSON 格式有误，请检查括号、引号和逗号。')
  }
  return parseElements(raw)
}

type StorageAPI = Pick<Storage, 'getItem' | 'setItem'>

function read(storage: StorageAPI): Record<string, unknown> {
  const text = storage.getItem(WORKSPACE_KEY)
  if (!text) return {}
  try {
    const value = JSON.parse(text)
    if (value && typeof value === 'object' && !Array.isArray(value)) return value
  } catch {
    // 不用空对象回写损坏的本地数据。
  }
  throw new Error('本地工程索引损坏，已保留原始数据。可先将画布导出为 JSON。')
}

function write(storage: StorageAPI, items: Record<string, unknown>) {
  try {
    storage.setItem(WORKSPACE_KEY, JSON.stringify(items))
  } catch {
    throw new Error('无法写入浏览器存储，请检查可用空间或导出 JSON。')
  }
}

export function listProjects(storage: StorageAPI) {
  return Object.entries(read(storage)).reverse().map(([id, raw]) => {
    const item = raw as Partial<Project> | null
    return {
      id, valid: Array.isArray(item?.elements), name: typeof item?.name === 'string' ? item.name : '未命名电路',
      count: Array.isArray(item?.elements) ? item.elements.length : 0,
    }
  })
}

export function loadProject(storage: StorageAPI, id: string) {
  const item = read(storage)[id] as Partial<Project> | undefined
  if (!item) throw new Error('本地工程已不存在。')
  return { ...parseElements(item.elements), name: typeof item.name === 'string' ? item.name : '未命名电路' }
}

export function saveProject(storage: StorageAPI, project: Project) {
  const name = project.name.trim()
  if (!name) throw new Error('请输入工程名称。')
  const items = read(storage)
  let id = Date.now()
  while (Object.hasOwn(items, id)) id++
  items[id] = { name, elements: project.elements }
  write(storage, items)
  return String(id)
}

export function deleteProject(storage: StorageAPI, id: string) {
  const items = read(storage)
  delete items[id]
  write(storage, items)
}
