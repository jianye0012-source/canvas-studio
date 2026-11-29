import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'

import { t } from '../../platform/i18n'
import { IconBrush, IconClose, IconFilm, IconLink, stroke } from '../../ui/icons'
import { hasCategory, type Category } from '../direction'
import { categoryLabel } from '../labels'
import { clearOwn, overridden, pinToCanvas, sourceName, type Owner } from './owner'

const IconPalette = ({ size = 16 }: { size?: number }) => stroke(size, (
  <>
    <path d="M10 3a7 7 0 1 0 0 14c1.2 0 1.6-.8 1.3-1.6-.4-1 .2-2 1.3-2H15a3 3 0 0 0 3-3c0-4-3.6-7.4-8-7.4z" />
    <circle cx="6.5" cy="9" r="1" /><circle cx="9" cy="6" r="1" /><circle cx="13" cy="6.5" r="1" />
  </>
))
const IconCompose = ({ size = 16 }: { size?: number }) => stroke(size, <><rect x="3" y="4.5" width="14" height="11" rx="1.5" /><path d="M7.7 4.5v11M12.3 4.5v11M3 8.2h14M3 11.8h14" opacity=".6" /></>)
const IconCamera = ({ size = 16 }: { size?: number }) => stroke(size, <><path d="M3 6.5h3l1.5-2h5l1.5 2h3v9H3z" /><circle cx="10" cy="10.8" r="2.8" /></>)
const IconPin = ({ size = 14 }: { size?: number }) => stroke(size, <><path d="M10 17v-4M6 13h8l-1.5-3V5.5h1V3h-7v2.5h1V10z" /></>)

export const CATEGORY_ICONS: Record<Category, (p: { size?: number }) => ReactNode> = {
  style: IconBrush,
  palette: IconPalette,
  composition: IconCompose,
  camera: IconCamera,
  rhythm: IconFilm,
}

export function gridKeys(e: KeyboardEvent<HTMLElement>) {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-item]')]
  const at = items.indexOf(document.activeElement as HTMLElement)
  if (at < 0) return
  const next = e.key === 'ArrowUp' || e.key === 'ArrowDown' ? rowNeighbour(items, at, e.key === 'ArrowDown') : { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: items.length - 1 }[e.key]!
  if (next < 0 || next >= items.length) return
  e.preventDefault()
  items[next].focus()
}

function rowNeighbour(items: HTMLElement[], at: number, down: boolean): number {
  const boxes = items.map((el) => el.getBoundingClientRect())
  const from = boxes[at]
  const below = (b: DOMRect) => (down ? b.top >= from.bottom - 1 : b.bottom <= from.top + 1)
  const rows = boxes.filter(below).map((b) => b.top)
  if (!rows.length) return -1
  const row = down ? Math.min(...rows) : Math.max(...rows)
  const centre = (b: DOMRect) => b.left + b.width / 2
  let best = -1
  boxes.forEach((b, i) => {
    if (b.top !== row) return
    if (best < 0 || Math.abs(centre(b) - centre(from)) < Math.abs(centre(boxes[best]) - centre(from))) best = i
  })
  return best
}

interface Props { owner: Owner; category: Category; onClose: () => void; children: ReactNode; tabs?: ReactNode }

export function PickerFrame({ owner, category, onClose, children, tabs }: Props) {
  const Icon = CATEGORY_ICONS[category]
  const from = owner.merged.from[category]
  const own = hasCategory(owner.own, category)
  const shadowed = own && owner.kind !== 'style' && overridden(owner, category)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const find = (q: string) => ref.current?.querySelector<HTMLElement>(q)
    const id = requestAnimationFrame(() => (find('[data-item][aria-pressed="true"]') ?? find('[data-item]') ?? find('[role="spinbutton"]'))?.focus())
    return () => cancelAnimationFrame(id)
  }, [])
  return (
    <div ref={ref} className="cr-dir-frame" role="dialog" aria-label={categoryLabel(category)}>
      <header>
        <Icon size={16} />
        <b>{categoryLabel(category)}</b>
        {from && !own && <span className="cr-dir-from"><IconLink size={12} />{t('dir.from', sourceName(from))}</span>}
        {shadowed && <span className="cr-dir-from">{t('dir.overrides')}</span>}
        <span className="cr-gen-fill" />
        {own && owner.kind !== 'style' && (
          <button className="cr-dir-act" title={t('dir.pinTip')} onClick={() => { pinToCanvas(owner.id, category); onClose() }}><IconPin />{t('dir.pin')}</button>
        )}
        {own && <button className="cr-dir-act" onClick={() => clearOwn(owner.id, category)}>{t(from || shadowed ? 'dir.useWired' : 'dir.clear')}</button>}
        <button className="cr-dir-x" aria-label={t('dir.close')} onClick={onClose}><IconClose size={16} /></button>
      </header>
      {tabs}
      <div className="cr-dir-body">{children}</div>
    </div>
  )
}

export function Tabs<T extends string>({ value, options, label, onChange }: { value: T; options: readonly T[]; label: (v: T) => string; onChange: (v: T) => void }) {
  return (
    <nav className="cr-dir-tabs" role="tablist">
      {options.map((o) => (
        <button key={o} role="tab" aria-selected={o === value} className={o === value ? 'is-active' : ''} onClick={() => onChange(o)}>{label(o)}</button>
      ))}
    </nav>
  )
}
