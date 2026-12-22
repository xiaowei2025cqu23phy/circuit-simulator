import type { ButtonHTMLAttributes } from 'react'
import type { Editor } from '../hooks/useEditor.ts'
import { tools, type Tool } from '../editor/tools.ts'
import { ToolIcon } from './Symbols.tsx'

interface IconProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string
  shortcut?: string
  pressed?: boolean
}

export function IconButton({ label, shortcut, className = '', pressed, children, ...props }: IconProps) {
  return (
    <button type="button" title={shortcut ? `${label} (${shortcut})` : label} aria-label={label}
      aria-pressed={pressed} className={`icon-button ${className}`} {...props}>
      {children}
    </button>
  )
}

export function ToolButton({ editor, tool, text }: { editor: Editor, tool: Tool, text?: boolean }) {
  const { name, key } = tools[tool]
  return (
    <IconButton label={name} shortcut={key} pressed={editor.tool === tool}
      data-tool={tool} disabled={editor.live && tool !== 'select' && tool !== 'pan'}
      onClick={() => editor.chooseTool(tool)}>
      <ToolIcon tool={tool} size={23} />
      {text && <span>{name}</span>}
    </IconButton>
  )
}
