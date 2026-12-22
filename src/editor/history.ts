export interface History<T> {
  past: T[]
  current: T
  future: T[]
  group?: string
}

export function initialHistory<T>(current: T): History<T> {
  return { past: [], current, future: [] }
}

/** 历史记录只保存不可变快照的引用。同一次输入编辑合并为一个撤销点。 */
export function commit<T>(h: History<T>, current: T, group?: string): History<T> {
  if (current === h.current) return h
  const past = group && group === h.group ? h.past : [...h.past, h.current].slice(-60)
  return { past, current, future: [], group }
}

export function travel<T>(h: History<T>, direction: 'undo' | 'redo'): History<T> {
  if (direction === 'undo') {
    if (!h.past.length) return h
    return { past: h.past.slice(0, -1), current: h.past.at(-1)!, future: [...h.future, h.current] }
  }
  if (!h.future.length) return h
  return { past: [...h.past, h.current], current: h.future.at(-1)!, future: h.future.slice(0, -1) }
}
