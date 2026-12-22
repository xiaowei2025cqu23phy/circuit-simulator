import { useState } from 'react'
import { commit, initialHistory, travel } from '../editor/history.ts'

export function useHistory<T>(initial: T) {
  const [state, setState] = useState(() => initialHistory(initial))
  const push = (next: T, group?: string) => setState(prev => commit(prev, next, group))
  const endGroup = () => setState(prev => prev.group ? { ...prev, group: undefined } : prev)
  function go(direction: 'undo' | 'redo') {
    const next = travel(state, direction)
    if (next === state) return
    setState(next)
    return next.current
  }
  return { current: state.current, push, endGroup, go, canUndo: !!state.past.length, canRedo: !!state.future.length }
}
