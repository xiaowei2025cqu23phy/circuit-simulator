import { useEffect, useEffectEvent } from 'react'
import { GRID } from '../editor/geometry.ts'
import { toolKeys } from '../editor/tools.ts'
import type { Editor } from './useEditor.ts'

interface Actions {
  editor: Editor
  search: () => void
  save: () => void
  toggle: () => void
  help: () => void
  open: () => void
}

const arrows: Record<string, [number, number]> = {
  arrowup: [0, -GRID], arrowdown: [0, GRID], arrowleft: [-GRID, 0], arrowright: [GRID, 0],
}

export function useShortcuts({ editor, search, save, toggle, help, open }: Actions) {
  const handle = useEffectEvent((event: KeyboardEvent) => {
    const el = event.target
    if (event.isComposing || event.altKey || document.querySelector('dialog[open]')) return
    if (el instanceof HTMLElement && (el.isContentEditable || el.matches('input, textarea, select'))) return
    const key = event.key.toLowerCase()
    const mod = event.ctrlKey || event.metaKey
    if (mod) {
      const actions: Record<string, () => void> = {
        z: event.shiftKey ? editor.redo : editor.undo, y: editor.redo, c: editor.copy,
        s: save, o: open, a: () => { editor.chooseTool('select'); editor.select(editor.elements.map(item => item.id)) },
        v: () => editor.paste(), d: () => editor.paste(true),
      }
      const action = actions[key]
      if (!action) return
      event.preventDefault()
      if (!event.repeat) action()
      return
    }

    if (key === 'escape') {
      editor.select([])
      editor.chooseTool('select')
    } else if (key === 'delete' || key === 'backspace') editor.remove()
    else if (key === 'r' && event.shiftKey) editor.turn()
    else if (key === 'f') editor.fit()
    else if (key === '/') search()
    else if (key === '?') help()
    else if (key === ' ' && !(el instanceof HTMLButtonElement)) { if (!event.repeat) toggle() }
    else if (arrows[key]) editor.move(...arrows[key])
    else {
      const tool = toolKeys.get(key)
      if (!tool) return
      editor.chooseTool(tool)
    }
    event.preventDefault()
  })
  useEffect(() => {
    const listener = (e: KeyboardEvent) => handle(e)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
}
