import { useReactFlow } from '@xyflow/react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { linkUpstream } from '../../canvas/derive'
import { t } from '../../platform/i18n'
import { loadHistory, loadSubjects, subjectLink, useHistory, useLibrary } from '../../library/library'
import { loadCast, useCast } from '../../library/builtinCast'
import { currentOutput, isKind, kindNode, upstream, useReel, type ReelNode } from '../../canvas/store'
import { pickFiles } from '../../ui/files'
import { IconClose, IconPlus, IconUpload, KIND_ICONS, stroke } from '../../ui/icons'
import { framesInOrder, plannedCounts } from '../generate'
import { effectiveMode } from '../videoModes'
import { Popover } from '../../ui/Popover'
import { IconCanvas } from './icons'
import { addRef, startPick, stopPick, toggleRef, usePick } from './pick'
import { accepted } from '../refs'

const IconSwap = () => stroke(14, <path d="M4 7h11l-3-3M16 13H5l3 3" />)

const TABS = ['subjects', 'history'] as const
const SHOWN = 60

function Assets({ node, onDone }: { node: ReelNode; onDone: () => void }) {
  const [tab, setTab] = useState<typeof TABS[number]>('subjects')
  const subjects = useLibrary((s) => s.subjects)
  const entries = useHistory((s) => s.entries)
  const cast = useCast((s) => s.cast)
  useEffect(() => { void loadSubjects(); void loadHistory(); void loadCast() }, [])
  const items = tab === 'subjects'
    ? [...subjects, ...cast].map((s) => ({ key: s.id, src: s.image, kind: 'image' as const, name: s.name, subject: subjectLink(s) }))
    : entries.filter((e) => accepted(node).includes(e.kind)).slice(0, SHOWN).map((e) => ({ key: e.src, src: e.src, kind: e.kind, name: e.name, subject: undefined }))
  return (
    <>
      <div className="cr-side-tabs">
        {TABS.map((k) => <button key={k} className={k === tab ? 'is-active' : ''} onClick={() => setTab(k)}>{t(`ref.tab.${k}`)}</button>)}
      </div>
      {items.length === 0 && <div className="cr-side-empty">{t(`ref.empty.${tab}`)}</div>}
      <div className="cr-ref-grid">
        {items.map((it) => (
          <button key={it.key} title={it.name} onClick={() => { addRef(node, it.src, it.kind, it.name, it.subject); onDone() }}>
            {it.kind === 'video' ? <video src={it.src} muted preload="metadata" /> : it.kind === 'audio' ? <span className="cr-ref-audio">{(() => { const Icon = KIND_ICONS.audio; return <Icon size={20} /> })()}<small>{it.name}</small></span> : <img src={it.src} loading="lazy" />}
          </button>
        ))}
      </div>
    </>
  )
}

export function RefPicker({ node }: { node: ReelNode }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const upload = () => {
    close()
    void pickFiles(accepted(node).map((k) => `${k}/*`).join(','), true).then((files) => linkUpstream(node, files.slice(0, 9)))
  }
  return (
    <>
      <button ref={ref} className={`cr-chip${open ? ' is-open' : ''}`} onClick={() => setOpen(!open)}><IconPlus size={14} />{t('gen.reference')}</button>
      <Popover anchor={ref.current} open={open} onClose={close} className="cr-ref-menu">
        <div className="cr-ref-actions">
          <button onClick={() => { close(); startPick(node.id) }}><IconCanvas />{t('ref.fromCanvas')}</button>
          <button onClick={upload}><IconUpload size={16} />{t('ref.upload')}</button>
        </div>
        <Assets node={node} onDone={close} />
      </Popover>
    </>
  )
}

/** Image and first/last frame modes: which picture is the first frame and which the last, by node id (a picture still rendering counts). */
function frameRoles(node: ReelNode, ups: ReelNode[]): Record<string, 'first' | 'last'> {
  if (!isKind(node, 'video') || node.data.op) return {}
  const mode = effectiveMode(node.data.settings.mode, plannedCounts(node))
  const images = ups.filter((u) => u.type === 'image' && (currentOutput(u) || u.data.prompt.trim() || u.data.job))
  if (mode === 'image' && images.length === 1) return { [images[0].id]: 'first' }
  if (mode !== 'frames' || images.length !== 2) return {}
  const [first, last] = framesInOrder(mode, images, node.data.settings.swapFrames)
  return { [first.id]: 'first', [last.id]: 'last' }
}

export function RefThumbs({ node }: { node: ReelNode }) {
  useReel((s) => s.edges)
  const ups = upstream(node.id).filter((u) => u.type !== 'style')
  if (!ups.length) return null
  const roles = frameRoles(node, ups)
  const swap = () => {
    const live = kindNode(node.id, 'video')
    if (live) useReel.getState().patch(node.id, { settings: { ...live.data.settings, swapFrames: !live.data.settings.swapFrames } })
  }
  return (
    <div className="cr-ref-thumbs">
      {ups.map((u, i) => {
        const src = currentOutput(u)
        const Icon = KIND_ICONS[u.type!]
        const role = roles[u.id]
        const control = u.data.op?.type === 'motion'
        return (
          <span key={u.id} className={`cr-ref-thumb${role || control ? ' has-role' : ''}`} title={u.data.name}>
            {u.type === 'image' && src ? <img src={src} /> : u.type === 'video' && src ? <video src={src} muted preload="metadata" /> : <Icon size={18} />}
            <b>{i + 1}</b>
            {role && <em>{t(role === 'first' ? 'ref.firstFrame' : 'ref.lastFrame')}</em>}
            {control && <em>{t('ref.control')}</em>}
            <button title={t('ref.remove')} onClick={() => toggleRef(node.id, u.id)}><IconClose size={10} /></button>
          </span>
        )
      })}
      {Object.keys(roles).length > 1 && <button className="cr-ref-swap" title={t('ref.swapFramesTip')} onClick={swap}><IconSwap />{t('ref.swapFrames')}</button>}
    </div>
  )
}

export function PickBanner({ node }: { node: ReelNode }) {
  const active = usePick((s) => s.target === node.id)
  const rf = useReactFlow()
  useEffect(() => {
    if (!active) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') stopPick() }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [active])
  if (!active) return null
  return createPortal(
    <div className="cr-pick-banner">
      <IconCanvas size={18} /><b>{t('ref.pickTitle')}</b>
      <button onClick={() => void rf.fitView({ nodes: [{ id: node.id }], duration: 300, padding: 0.4, maxZoom: 1 })}>{t('ref.backToNode')}</button>
      <button className="cr-pick-x" title={t('ref.exit')} onClick={stopPick}><IconClose size={16} /></button>
    </div>,
    document.body,
  )
}
