import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { IconButton } from './Controls.tsx'

export function Modal({ title, close, children, className = '' }: {
  title: string, close: () => void, children: ReactNode, className?: string,
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return createPortal(<dialog ref={ref} aria-labelledby={heading} className={`modal ${className}`}
    onCancel={e => { e.preventDefault(); close() }}
    onClick={e => { if (e.target === e.currentTarget) close() }}>
    <div className="modal-frame">
      <header className="modal-header">
        <h2 id={heading}>{title}</h2>
        <IconButton label="关闭弹窗" onClick={close}><X /></IconButton>
      </header>
      <div className="modal-content" tabIndex={className === 'help-dialog' ? 0 : undefined}>{children}</div>
    </div>
  </dialog>, document.body)
}
