import { useEffect, useRef, useState, type ReactNode } from 'react'

import { t } from '../../platform/i18n'
import { Popover } from '../../ui/Popover'

export function Cell({ label, className = '', content, children }: { label: string; className?: string; content: ReactNode; children: (close: () => void) => ReactNode }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <button ref={ref} className={`cr-sc-cell ${className}${open ? ' is-open' : ''}`} title={t('shots.editCell', label)} onClick={() => setOpen(true)}>{content}</button>
      {open && (
        <Popover anchor={ref.current} open onClose={() => setOpen(false)} placement="bottom" className="cr-sc-pop">
          {children(() => setOpen(false))}
        </Popover>
      )}
    </>
  )
}

export function useFlush(save: () => void) {
  const latest = useRef(save)
  const done = useRef(false)
  latest.current = save
  const flush = () => {
    if (done.current) return
    done.current = true
    latest.current()
  }
  useEffect(() => () => { if (!done.current) latest.current() }, [])
  return flush
}
