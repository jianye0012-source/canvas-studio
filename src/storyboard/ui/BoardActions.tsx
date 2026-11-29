import { useRef, useState, type ReactNode } from 'react'

import { deriveOp, label } from '../../canvas/derive'
import { t } from '../../platform/i18n'
import type { ReelNode } from '../../canvas/store'
import { IconChevron, IconExpand, IconGrid, IconMore, IconScissors } from '../../ui/icons'
import { Lightbox } from '../../ui/Lightbox'
import { Popover } from '../../ui/Popover'
import { stamp } from '../../audio/trim'
import { IconPortrait } from '../../tools/ui/icons'
import { useTool } from '../../tools/mode'
import { opOutput } from '../../tools/ops'
import type { Item } from '../../tools/ui/Bar'
import { useBarCtx } from '../../tools/ui/Toolbar'
import { itemsIn, type BarCtx, type BarKind } from '../../tools/ui/tools'
import '../../styles/canvas.css'

const MIN_TRIM = 1
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2]

interface Props { node: ReelNode; src: string; onOpen: (id: string) => void; onLocate: (id: string) => void }

interface Group { from: string | [string, number][]; menu?: { icon: ReactNode; label?: string }; face?: { icon: ReactNode; label: string } }

const GROUPS: Record<BarKind, Group[]> = {
  image: [
    { from: 'portrait', menu: { icon: <IconPortrait />, label: 'tb.portrait' } },
    { from: 'create' },
    { from: 'grid', menu: { icon: <IconGrid />, label: 'tools.grid' } },
    { from: [['edit', 0], ['edit', 5], ['marks', 1]], menu: { icon: <IconMore /> } },
  ],
  video: [{ from: [['breakdown', 1]], face: { icon: <IconScissors size={16} />, label: 'ba.clip' } }],
  audio: [{ from: 'edit' }],
}

function Act({ item }: { item: Item }) {
  return <button className="cr-ba-btn" title={item.title} disabled={item.disabled} onClick={item.act}>{item.icon}<span>{item.label}</span></button>
}

function Menu({ icon, label, items }: { icon: ReactNode; label?: string; items: Item[] }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <button ref={ref} className={`cr-ba-btn${open ? ' is-open' : ''}`} title={label ? undefined : t('storyboard.more')} onClick={() => setOpen(!open)}>
        {icon}{label && <span>{label}</span>}{label && <IconChevron />}
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} placement="bottom" className="cr-zoom-menu cr-ba-menu">
        {items.map((it) => <button key={it.label} title={it.title} disabled={it.disabled} onClick={() => { setOpen(false); it.act() }}>{it.icon}{it.label}</button>)}
      </Popover>
    </>
  )
}

function groupItems({ from }: Group, kind: BarKind, ctx: BarCtx): Item[] {
  if (typeof from === 'string') return itemsIn(kind, from, ctx).map(([, item]) => item)
  return from.flatMap(([slot, order]) => itemsIn(kind, slot, ctx).flatMap(([e, item]) => (e.order === order ? [item] : [])))
}

function Actions({ node, src, onOpen, onLocate, open }: Props & { open?: (tool: string) => void }) {
  const kind = node.type as BarKind
  const [overlay, show] = useState<ReactNode>(null)
  const ctx = useBarCtx(node, src, show, open ?? ((tool) => { onLocate(node.id); useTool.getState().open(node.id, tool) }), (op, name, start = false) => {
    const id = deriveOp(node, op, name, opOutput(op), start)
    onOpen(id)
    return id
  })
  return (
    <div className="cr-ba">
      {GROUPS[kind].map((g, i) => {
        const items = groupItems(g, kind, ctx)
        if (g.menu) return items.length > 0 && <Menu key={i} icon={g.menu.icon} label={g.menu.label && t(g.menu.label)} items={items} />
        return items.map((item) => <Act key={item.label} item={g.face ? { ...item, ...g.face, label: t(g.face.label) } : item} />)
      })}
      {kind === 'image' && <span className="cr-gen-fill" />}
      {kind === 'image' && (
        <button className="cr-ba-btn" title={t('tools.fullscreen')} onClick={() => show(<Lightbox src={src} kind="image" onClose={() => show(null)} />)}>
          <IconExpand size={16} />
        </button>
      )}
      {overlay}
    </div>
  )
}

function TrimEditor({ node, src, onOpen, onClose }: Props & { onClose: () => void }) {
  const [duration, setDuration] = useState(0)
  const [[start, end], setRange] = useState<[number, number]>([0, 0])
  const short = end - start < MIN_TRIM
  const apply = () => {
    if (short) return
    onOpen(deriveOp(node, { type: 'trimAudio', start: Math.round(start * 100) / 100, duration: Math.round((end - start) * 100) / 100 }, label('ba.trimName', node.data.name), 'audio'))
    onClose()
  }
  return (
    <div className="cr-ba-editor">
      <audio src={src} preload="metadata" onLoadedMetadata={(e) => { const d = e.currentTarget.duration; setDuration(d); setRange([0, d]) }} />
      <div className="cr-ba-trim">
        <input type="range" min={0} max={duration} step={0.1} value={start} onChange={(e) => setRange([Math.min(Number(e.target.value), end), end])} />
        <input type="range" min={0} max={duration} step={0.1} value={end} onChange={(e) => setRange([start, Math.max(Number(e.target.value), start)])} />
      </div>
      <div className="cr-ba-row">
        <span className="cr-ba-chip">{stamp(start)} - {stamp(end)} · {t('storyboard.seconds', (end - start).toFixed(1))}</span>
        {short && duration > 0 && <span className="cr-ba-error">{t('ba.trimMin', MIN_TRIM)}</span>}
        <span className="cr-gen-fill" />
        <button className="cr-ba-ghost" onClick={onClose}>{t('ba.cancel')}</button>
        <button className="cr-ba-go" disabled={short} onClick={apply}>{t('ba.confirm')}</button>
      </div>
    </div>
  )
}

function SpeedEditor({ node, onOpen, onClose }: Props & { onClose: () => void }) {
  const [rate, setRate] = useState(1)
  const apply = () => {
    if (rate !== 1) onOpen(deriveOp(node, { type: 'speedAudio', rate }, `${node.data.name}_${rate}x`, 'audio'))
    onClose()
  }
  return (
    <div className="cr-ba-editor">
      <div className="cr-ba-row">
        {SPEEDS.map((s) => <button key={s} className={`cr-ba-speed${s === rate ? ' is-active' : ''}`} onClick={() => setRate(s)}>{s}x</button>)}
        <span className="cr-gen-fill" />
        <button className="cr-ba-ghost" onClick={onClose}>{t('ba.cancel')}</button>
        <button className="cr-ba-go" onClick={apply}>{t('ba.confirm')}</button>
      </div>
    </div>
  )
}

function AudioActions(props: Props) {
  const [mode, setMode] = useState<string | null>(null)
  const close = () => setMode(null)
  return (
    <>
      <Actions {...props} open={(tool) => setMode(mode === tool ? null : tool)} />
      {mode === 'trim' && <TrimEditor {...props} onClose={close} />}
      {mode === 'speed' && <SpeedEditor {...props} onClose={close} />}
    </>
  )
}

export function BoardActions(props: Props) {
  if (props.node.type === 'audio') return <AudioActions {...props} />
  if (props.node.type === 'image' || props.node.type === 'video') return <Actions {...props} />
  return null
}
