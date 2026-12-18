import { useLayoutEffect, useRef, type ReactNode } from 'react'

const MARGIN = 12
const WIDTH = 180

export type FlyoutAt = { left: number; top: number }

export function flyoutAt(el: HTMLElement): FlyoutAt {
  const r = el.getBoundingClientRect()
  return { left: r.right + WIDTH + 8 > innerWidth ? r.left - WIDTH - 8 : r.right + 8, top: r.top - 6 }
}

export function Flyout({ at, className = '', children }: { at: FlyoutAt; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const el = ref.current!
    const over = el.getBoundingClientRect().bottom - (innerHeight - MARGIN)
    if (over > 0) el.style.top = `${Math.max(MARGIN, at.top - over)}px`
  }, [at])

  return (
    <div ref={ref} className={`cr-popover cr-add-sub ${className}`} style={{ left: at.left, top: at.top, width: WIDTH, maxHeight: innerHeight - 2 * MARGIN, overflowY: 'auto' }} role="menu">
      {children}
    </div>
  )
}
