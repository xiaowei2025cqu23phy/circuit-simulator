import { useState, type RefObject } from 'react'
import { Search, Shapes } from 'lucide-react'
import { searchLibrary, tools, type Tool } from '../editor/tools.ts'
import type { Editor } from '../hooks/useEditor.ts'
import { ToolIcon } from './Symbols.tsx'

export function Library({ editor, searchRef, close }: {
  editor: Editor, searchRef: RefObject<HTMLInputElement | null>, close?: () => void,
}) {
  const [text, setText] = useState('')
  const groups = searchLibrary(text)
  function choose(tool: Tool) {
    editor.chooseTool(tool)
    setText('')
    searchRef.current?.blur()
    close?.()
  }
  return <aside className="panel library" aria-label="元件库">
    <h2 className="panel-title"><Shapes />元件库</h2>
    <div className="search-wrap">
      <Search size={16} />
      <input type="search" ref={searchRef} aria-label="搜索元件" placeholder="搜索元件" value={text}
        onChange={e => setText(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && groups.length && !editor.live && !e.nativeEvent.isComposing) choose(groups[0].items[0])
          if (e.key === 'Escape') { setText(''); e.currentTarget.blur() }
        }} />
      {!text && <kbd>/</kbd>}
    </div>
    <div className="tool-list">
      {!!close && !text && <div className="edit-options">
        {(['select', 'move', 'pan', 'delete'] as const).map(t => <button key={t}
          disabled={editor.live && !['select', 'pan'].includes(t)} onClick={() => choose(t)} aria-pressed={t === editor.tool}>
          <ToolIcon tool={t} />{tools[t].name}
        </button>)}
      </div>}
      {groups.map(group => <section key={group.title}>
        <h3>{group.title}</h3>
        {group.items.map(t => <button key={t} onClick={() => choose(t)} aria-pressed={editor.tool === t}
          disabled={editor.live} title={tools[t].help} aria-keyshortcuts={tools[t].key} data-tool={t}>
          <ToolIcon tool={t} size={27} /><span>{tools[t].name}</span><kbd aria-hidden="true">{tools[t].key}</kbd>
        </button>)}
      </section>)}
      {!groups.length && <p className="subtle">未找到匹配的元件</p>}
    </div>
  </aside>
}
