import { NodeToolbar, Position, useStore } from '@xyflow/react'
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { create } from 'zustand'
import { useBelowTopBar } from '../../canvas/ui/belowTopBar'

import { t } from '../../platform/i18n'
import { IconChevron } from '../../ui/icons'
import '../../styles/canvas.css'

export interface Item { icon?: ReactNode; label: string; act: () => void; disabled?: boolean; title?: string; sep?: boolean; sub?: (close: () => void) => ReactNode }

function SubItem({ item, close }: { item: Item; close: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="cr-tb-sub" onPointerEnter={() => setOpen(true)} onPointerLeave={() => setOpen(false)}>
      <button role="menuitem" className={open ? 'is-open' : ''}>{item.icon}{item.label}<IconChevron /></button>
      {open && <div className="cr-tb-subpanel">{item.sub!(close)}</div>}
    </div>
  )
}

const EDGE = 8

/** Shifts a node toolbar sideways so it stays inside the window when its node sits near an edge. */
function useInView(id: string) {
  const ref = useRef<HTMLDivElement>(null)
  const [shift, setShift] = useState(0)
  const current = useRef(0)
  useStore((s) => `${s.transform.join()}|${s.width}|${s.nodeLookup.get(id)?.internals.positionAbsolute.x}`)
  const fit = () => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const [left, right] = [r.left - current.current, r.right - current.current]
    const next = left < EDGE ? EDGE - left : right > innerWidth - EDGE ? Math.max(EDGE - left, innerWidth - EDGE - right) : 0
    if (Math.abs(next - current.current) > 0.5) setShift((current.current = next))
  }
  useLayoutEffect(fit)
  useEffect(() => {
    // lazy panels fill in after the toolbar rendered: measure again when the content changes size
    const observer = new ResizeObserver(fit)
    if (ref.current) observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return { ref, style: shift ? { transform: `translateX(${shift}px)` } : undefined }
}

export function Shell({ id, scaled = false, bottom = false, plain = false, children }: { id: string; scaled?: boolean; bottom?: boolean; plain?: boolean; children: ReactNode }) {
  const zoom = useStore((s) => s.transform[2])
  const k = scaled ? zoom : 1
  const view = useInView(id)
  const marker = useBelowTopBar()
  return (
    <NodeToolbar nodeId={id} position={bottom ? Position.Bottom : Position.Top} offset={(bottom ? 16 : scaled ? 32 : 40) * k} isVisible className="cr-tb-host nodrag nopan nowheel">
      <div ref={view.ref} style={view.style}>
        {plain ? children : <div className={`cr-tb${scaled ? ' is-compact' : ''}`} style={{ zoom: k }}>{children}</div>}
      </div>
      {!bottom && <span ref={marker} hidden />}
    </NodeToolbar>
  )
}


export function Btn({ icon, label, title, disabled, onClick }: { icon?: ReactNode; label: string; title?: string; disabled?: boolean; onClick: () => void }) {
  return <button className="cr-tb-btn" title={title} disabled={disabled} onClick={onClick}>{icon}<span>{label}</span></button>
}

export function IconBtn({ icon, title, active, disabled, onClick }: { icon: ReactNode; title: string; active?: boolean; disabled?: boolean; onClick: () => void }) {
  return <button className={`cr-tb-icon${active ? ' is-active' : ''}`} title={title} aria-label={title} disabled={disabled} onClick={onClick}>{icon}</button>
}

export const Sep = ({ tall }: { tall?: boolean }) => <span className={`cr-tb-sep${tall ? ' is-tall' : ''}`} />

export function Menu({ items, close }: { items: Item[]; close: () => void }) {
  return (
    <div className="cr-tb-menu" role="menu">
      {items.map((i, at) => (
        // labels are not unique (the grid presets all read "split into N"): position keeps the list stable
        <Fragment key={`${i.label}#${at}`}>
          {i.sep && <hr className="cr-tb-menu-sep" />}
          {i.sub ? <SubItem item={i} close={close} /> : <button role="menuitem" disabled={i.disabled} title={i.title} onClick={() => { close(); i.act() }}>{i.icon}{i.label}</button>}
        </Fragment>
      ))}
    </div>
  )
}

/** The split menu open on the canvas: opening one closes any other. */
const useOpenSplit = create<{ id: string | null }>(() => ({ id: null }))

export function Split({ icon, label, title, items, onPrimary }: { icon: ReactNode; label?: string; title?: string; items: Item[]; onPrimary?: () => void }) {
  const id = useId()
  const open = useOpenSplit((s) => s.id === id)
  const ref = useRef<HTMLDivElement>(null)
  const close = () => { if (useOpenSplit.getState().id === id) useOpenSplit.setState({ id: null }) }
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) close() }
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('keydown', escape)
    }
  })
  useEffect(() => close, [])
  const primary = onPrimary ?? items[0].act
  return (
    <div ref={ref} className="cr-tb-split">
      <button
        className="cr-tb-btn cr-tb-split-main"
        title={title ?? items[0].title}
        aria-label={title}
        onClick={() => { close(); if (onPrimary || !items[0].disabled) primary() }}
      >
        {icon}{label && <span>{label}</span>}
      </button>
      <button
        className={`cr-tb-btn cr-tb-split-more${open ? ' is-open' : ''}`}
        title={t('tb.more')}
        aria-label={t('tb.more')}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => useOpenSplit.setState({ id: open ? null : id })}
      >
        <IconChevron />
      </button>
      {open && <Menu items={items} close={close} />}
    </div>
  )
}
