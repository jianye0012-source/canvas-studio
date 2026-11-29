import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { IconCheck, IconClose } from '../../ui/icons'

export function Modal({ title, wide, onClose, children }: { title: string; wide?: boolean; onClose: () => void; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => root.current?.focus(), [])
  return createPortal(
    <div className="cr-sc-modal" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div
        ref={root}
        tabIndex={-1}
        className={`cr-sc-dialog${wide ? ' is-wide' : ''}`}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Escape' && !document.querySelector('.cr-popover')) onClose()
        }}
        onPaste={(e) => e.stopPropagation()}
      >
        <header><b>{title}</b><button className="cr-sc-close" onClick={onClose}><IconClose size={18} /></button></header>
        {children}
      </div>
    </div>,
    document.body,
  )
}

export const Check = ({ on, onClick }: { on: boolean; onClick: () => void }) => (
  <button type="button" className={`cr-sc-box${on ? ' is-on' : ''}`} onClick={onClick}>{on && <IconCheck size={12} />}</button>
)
