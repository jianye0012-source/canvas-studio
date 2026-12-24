import { useReactFlow } from '@xyflow/react'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'

import { linkUpstream } from '../../canvas/derive'
import { REF_MIME } from '../../canvas/refDrag'
import { t } from '../../platform/i18n'
import { loadHistory, loadSubjects, subjectLink, useHistory, useLibrary } from '../../library/library'
import { loadCast, useCast } from '../../library/builtinCast'
import { recentFirst } from '../../library/recent'
import { recordUploads } from '../../library/uploads'
import { IconManage } from '../../library/ui/libraryIcons'
import { useUi } from '../../canvas/ui/uiState'
import { outKind } from '../../actions/kinds'
import { currentOutput, isKind, upstream, useReel, type ReelNode } from '../../canvas/store'
import { focusNodes } from '../../canvas/ui/viewMoves'
import { pickFiles } from '../../ui/files'
import { IconClose, IconPlus, IconUpload, KIND_ICONS, stroke } from '../../ui/icons'
import { plannedCounts } from '../generate'
import { modelOf } from '../models'
import { effectiveMode, ignoredMedia, modeIgnored } from '../videoModes'
import { focusOn } from '../../canvas/focus'
import { Popover } from '../../ui/Popover'
import { IconCanvas } from './icons'
import { addRef, startPick, stopPick, toggleRef, usePick } from './pick'
import { accepted, REF_KINDS, type RefKind } from '../refs'
import { insertAtCaret, mentionable } from './PromptBox'
import { textTip, ThumbMedia } from './RefThumb'

const IconSwap = () => stroke(14, <path d="M4 7h11l-3-3M16 13H5l3 3" />)

const AudioIcon = KIND_ICONS.audio

const TABS = ['subjects', 'history'] as const
const SHOWN = 60

function Assets({ node, onDone }: { node: ReelNode; onDone: () => void }) {
  const [tab, setTab] = useState<typeof TABS[number]>('subjects')
  const subjects = useLibrary((s) => s.subjects)
  const entries = useHistory((s) => s.entries)
  const cast = useCast((s) => s.cast)
  useEffect(() => { void loadSubjects(); void loadHistory(); void loadCast() }, [])
  const items = tab === 'subjects'
    ? [...recentFirst(subjects), ...cast].map((s) => ({ key: s.id, src: s.image, kind: 'image' as const, name: s.name, subject: subjectLink(s) }))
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
            {it.kind === 'video' ? <video src={it.src} muted preload="metadata" />
              : it.kind === 'audio' ? <span className="cr-ref-audio"><AudioIcon size={20} /><small>{it.name}</small></span>
                : <img src={it.src} loading="lazy" />}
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
    void pickFiles(accepted(node).map((k) => `${k}/*`).join(','), true).then((files) => linkUpstream(node, recordUploads(files.slice(0, 9))))
  }
  return (
    <>
      <button ref={ref} className={`cr-chip${open ? ' is-open' : ''}`} onClick={() => setOpen(!open)}><IconPlus size={14} />{t('gen.reference')}</button>
      <Popover anchor={ref.current} open={open} onClose={close} className="cr-ref-menu">
        <div className="cr-ref-actions">
          <button onClick={() => { close(); startPick(node.id) }}><IconCanvas />{t('ref.fromCanvas')}</button>
          <button onClick={upload}><IconUpload size={16} />{t('ref.upload')}</button>
          <button onClick={() => { close(); useUi.setState({ panel: 'history', library: 'history', pickTo: { refs: node.id } }) }}><IconManage />{t('ref.library')}</button>
        </div>
        <Assets node={node} onDone={close} />
      </Popover>
    </>
  )
}

/** Image and first/last frame modes: which picture is the first frame and which the last, by node id (a picture still rendering counts). */
function frameRoles(node: ReelNode, ups: ReelNode[]): Record<string, 'first' | 'last'> {
  if (!isKind(node, 'video') || node.data.op) return {}
  const mode = effectiveMode(node.data.settings.mode, plannedCounts(node), modelOf(node.data.model)?.modes)
  const images = ups.filter((u) => u.type === 'image' && planned(u))
  if (mode === 'image' && images.length === 1) return { [images[0].id]: 'first' }
  if (mode !== 'frames' || images.length !== 2) return {}
  return { [images[0].id]: 'first', [images[1].id]: 'last' }
}

const planned = (u: ReelNode) => !!(currentOutput(u) || u.data.prompt.trim() || u.data.job)

const refKind = (u: ReelNode) => (u.data.op?.type === 'motion' ? undefined : REF_KINDS.find((k) => k === outKind(u)))

export function RefThumbs({ node, area }: { node: ReelNode; area?: RefObject<HTMLDivElement | null> }) {
  useReel((s) => s.edges)
  const [dragged, setDragged] = useState<string | null>(null)
  const ups = upstream(node.id).filter((u) => u.type !== 'style')
  if (!ups.length) return null
  const roles = frameRoles(node, ups)
  const linked = plannedCounts(node)
  const mode = isKind(node, 'video') && !node.data.op ? effectiveMode(node.data.settings.mode, linked, modelOf(node.data.model)?.modes) : null
  const unused: RefKind[] = mode ? ignoredMedia(mode, linked).map((m) => (m === 'images' ? 'image' : 'video')) : []
  const frames = Object.keys(roles)
  const { moveLink } = useReel.getState()
  const counts: Partial<Record<RefKind, number>> = {}
  const moving = ups.find((u) => u.id === dragged)
  return (
    <div className="cr-ref-thumbs nodrag">
      {ups.map((u) => {
        const src = currentOutput(u)
        const role = roles[u.id]
        const control = u.data.op?.type === 'motion'
        const kind = refKind(u)
        const at = kind && planned(u) ? (counts[kind] = (counts[kind] ?? 0) + 1) : 0
        const sortable = ups.filter((o) => outKind(o) === outKind(u)).length > 1
        const mentions = !!area && mentionable(u)
        const takes = !!moving && moving.id !== u.id && outKind(moving) === outKind(u)
        return (
          <span
            key={u.id}
            className={`cr-ref-thumb${role || control ? ' has-role' : ''}${dragged === u.id ? ' is-dragged' : ''}${kind && unused.includes(kind) ? ' is-unused' : ''}`}
            title={mode && kind && unused.includes(kind) ? `${u.data.name} · ${modeIgnored(mode, linked)}` : u.type === 'text' && u.data.text.trim() ? textTip(u.data.text) : u.data.name}
            onDoubleClick={() => focusOn([u.id])}
            draggable={sortable || mentions}
            onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData(REF_MIME, u.id); setDragged(u.id) }}
            onDragEnd={() => setDragged(null)}
            onDragOver={(e) => { if (takes) { e.preventDefault(); e.stopPropagation() } }}
            onDrop={(e) => { if (!takes) return; e.preventDefault(); e.stopPropagation(); moveLink(node.id, moving.id, u.id); setDragged(null) }}
          >
            <ThumbMedia node={u} src={src} timed={!role && !control} />
            {at > 0 && <b>{at}</b>}
            {role && <em>{t(role === 'first' ? 'ref.firstFrame' : 'ref.lastFrame')}</em>}
            {control && <em>{t('ref.control')}</em>}
            <button title={t('ref.remove')} onClick={() => toggleRef(node.id, u.id)}><IconClose size={10} /></button>
            {mentions && <button className="cr-ref-at" title={t('ref.mention')} onClick={() => insertAtCaret(node, area.current, `@${u.data.name} `)}>@</button>}
          </span>
        )
      })}
      {frames.length > 1 && <button className="cr-ref-swap" title={t('ref.swapFramesTip')} onClick={() => moveLink(node.id, frames[0], frames[1])}><IconSwap />{t('ref.swapFrames')}</button>}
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
      <button onClick={() => focusNodes(rf, [node.id])}>{t('ref.backToNode')}</button>
      <button className="cr-pick-x" title={t('ref.exit')} onClick={stopPick}><IconClose size={16} /></button>
    </div>,
    document.body,
  )
}
