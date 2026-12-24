import { useEffect, useRef, useState, type KeyboardEvent } from 'react'

import { sizeOf } from '../../canvas/mediaSize'
import { previewUrl } from '../../canvas/thumbs'
import { mediaInfo } from '../../platform/mediaInfo'
import { t } from '../../platform/i18n'
import { currentOutput, upstream, useReel, type ReelNode } from '../../canvas/store'
import { IconMaterials } from '../../ui/assetIcons'
import { IconChevronRight, KIND_ICONS } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { refBlock, type RefKind } from '../refs'
import '../../styles/canvas.css'

const KINDS = ['image', 'video', 'audio', 'text'] as const
const LINKED_SHOWN = 12

type Kind = typeof KINDS[number]

export interface Candidate { node: ReelNode; kind: Kind; linked: boolean; block: 'limit' | 'unsupported' | null }

function mentionCandidates(target: ReelNode, nodes: ReelNode[], query: string): Candidate[] {
  const ups = new Set(upstream(target.id).map((n) => n.id))
  const q = query.trim().toLowerCase()
  const all = nodes
    .filter((n) => n.id !== target.id && (KINDS as readonly string[]).includes(n.type!) && n.data.name.toLowerCase().includes(q))
    .map((n): Candidate => {
      const kind = n.type as Kind
      const linked = ups.has(n.id)
      return { node: n, kind, linked, block: linked || kind === 'text' ? null : refBlock(target, kind as RefKind) }
    })
  return [...all.filter((c) => c.linked), ...KINDS.flatMap((k) => all.filter((c) => !c.linked && c.kind === k))]
}

const selectable = (list: Candidate[]) => list.filter((c) => !c.block)

const THUMB_PX = 64

/** Size and length of a node's media, so nodes of the same name can be told apart: "1280×720 · 5.2s". */
function useFacts(kind: Kind, src: string | null): string {
  const [facts, setFacts] = useState('')
  useEffect(() => {
    if (!src || kind === 'text') return
    let on = true
    const shown = (parts: (string | false)[]) => { if (on) setFacts(parts.filter(Boolean).join(' · ')) }
    if (kind === 'image') void sizeOf(src).then((size) => shown([!!size && `${size[0]}×${size[1]}`]))
    else void mediaInfo(src).then((m) => shown([kind === 'video' && `${m.width}×${m.height}`, `${Math.round(m.duration * 10) / 10}s`]), () => undefined)
    return () => { on = false }
  }, [kind, src])
  return facts
}

function Row({ c, active, onPick }: { c: Candidate; active: boolean; onPick: (n: ReelNode) => void }) {
  const Icon = KIND_ICONS[c.kind]
  const src = currentOutput(c.node)
  const facts = useFacts(c.kind, src)
  const still = src && (c.kind === 'image' || c.kind === 'video') ? previewUrl(src, THUMB_PX, 1) : null
  return (
    <button
      className={`cr-mention-row${active ? ' is-active' : ''}`}
      disabled={!!c.block}
      title={c.block ? t(`parity.mention.${c.block}`) : c.node.data.name}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onPick(c.node)}
    >
      {still ? <img className="cr-chip-img" src={still} /> : <Icon size={14} />}
      <span>{c.node.data.name}</span>
      <small className="cr-mention-facts">{[t(`parity.mention.one.${c.kind}`), facts].filter(Boolean).join(' · ')}</small>
    </button>
  )
}

interface MenuProps { anchor: HTMLElement | null; target: ReelNode; onPick: (n: ReelNode) => void; onAssets?: () => void; onClose: () => void }

export function MentionMenu({ anchor, target, onPick, onAssets, onClose }: MenuProps) {
  useReel((s) => s.edges)
  const nodes = useReel((s) => s.nodes)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(-1)
  const [more, setMore] = useState(false)
  const search = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const id = setTimeout(() => search.current?.focus({ preventScroll: true }))
    return () => clearTimeout(id)
  }, [])
  const list = mentionCandidates(target, nodes, query)
  const picks = selectable(list)
  const linked = list.filter((c) => c.linked)
  const shownLinked = more || query ? linked : linked.slice(0, LINKED_SHOWN)
  const activeId = picks[active]?.node.id
  const row = (c: Candidate) => <Row key={c.node.id} c={c} active={c.node.id === activeId} onPick={onPick} />
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setActive(e.key === 'ArrowDown' ? Math.min(active + 1, picks.length - 1) : Math.max(-1, active - 1))
    } else if (e.key === 'Enter' && picks[active]) {
      e.preventDefault()
      onPick(picks[active].node)
    }
    if (e.key !== 'Escape') e.stopPropagation()
  }
  return (
    <Popover anchor={anchor} open onClose={onClose} className="cr-zoom-menu cr-mention">
      <input ref={search} className="cr-add-search" placeholder={t('add.search')} value={query} onChange={(e) => { setQuery(e.target.value); setActive(-1) }} onKeyDown={key} />
      {list.length === 0 && <div className="cr-mention-empty">{t('parity.mention.empty')}</div>}
      {linked.length > 0 && <h5>{t('parity.mention.linked')}</h5>}
      {shownLinked.map(row)}
      {shownLinked.length < linked.length && <button className="cr-mention-row" onMouseDown={(e) => e.preventDefault()} onClick={() => setMore(true)}>{t('parity.mention.more')}</button>}
      {KINDS.map((k) => {
        const items = list.filter((c) => !c.linked && c.kind === k)
        return items.length > 0 && <div key={k}><h5>{t(`parity.mention.kind.${k}`)}</h5>{items.map(row)}</div>
      })}
      {onAssets && (
        <button className="cr-mention-row cr-mention-assets" onMouseDown={(e) => e.preventDefault()} onClick={onAssets}>
          <IconMaterials size={14} /><span>{t('parity.mention.assets')}</span><IconChevronRight size={12} />
        </button>
      )}
    </Popover>
  )
}
