import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'

import { cameraName, camerasDeferred, loadCameraPresets, syncCameras, useCameraPanel, useCameraPresets } from '../cameraPresets'
import { t } from '../../platform/i18n'
import { likeOf, isSpeech } from '../models'
import { currentOutput, isKind, upstream, useReel, type ReelNode } from '../../canvas/store'
import { IconClose, IconExpand } from '../../ui/icons'
import { applyLinks, autoLinks, useAutoLink, type Hit } from '../autoLink'
import { AutoLinkTip } from './AutoLink'
import { mentionCandidates, MentionMenu, selectable } from './Mentions'
import { presetOf } from './PresetPicker'
import { placeCaret, readPrompt, renderPrompt, selectionOf, type PromptContext } from './promptDom'
import '../../styles/generation.css'

export function promptMax(node: ReelNode): number | undefined {
  if (node.type === 'video') return 2000
  if (node.type === 'audio') return isSpeech(node.data.model) ? 50000 : 4000
}

function placeholder(node: ReelNode): string {
  const preset = presetOf(node.data.op)
  if (preset) return t(`preset.hint.${preset}`)
  if (node.type === 'text') return t('rich.placeholder')
  if (node.type === 'audio' && likeOf(node.data.model) === '@sfx') return t('gen.placeholder.sfx')
  return t(node.type === 'audio' && isSpeech(node.data.model) ? 'gen.placeholder.speech' : `gen.placeholder.${node.type}`)
}

const camerasOf = (node: ReelNode) => (isKind(node, 'video') && node.data.settings.cameras) || []

function setPrompt(node: ReelNode, prompt: string) {
  const synced = syncCameras(prompt, camerasOf(node))
  useReel.getState().patch(node.id, synced ? { prompt: synced.prompt, settings: { ...node.data.settings, cameras: synced.cameras.length ? synced.cameras : undefined } } : { prompt })
}

export function insertAtCaret(node: ReelNode, area: HTMLElement | null, text: string) {
  const value = node.data.prompt
  const [start, end] = (area && selectionOf(area)) ?? [value.length, value.length]
  setPrompt(node, value.slice(0, start) + text + value.slice(end))
  const caret = start + text.length
  setTimeout(() => { if (area) { area.focus(); placeCaret(area, caret) } })
}

function context(node: ReelNode): PromptContext {
  const mentions = upstream(node.id).filter((n) => n.data.name.trim() && ['image', 'video', 'audio', 'text'].includes(n.type!))
  return {
    mentions: mentions.map((n) => ({ name: n.data.name, kind: n.type!, thumb: n.type === 'image' ? currentOutput(n) ?? undefined : undefined })),
    cameras: camerasOf(node).map(cameraName),
    muted: node.type === 'video' && camerasDeferred(node.data.settings.mode),
  }
}

interface AreaProps { node: ReelNode; area: RefObject<HTMLDivElement | null>; className: string; onSubmit: () => void; hint?: string; disabled?: boolean }

function PromptArea({ node, area, className, onSubmit, hint, disabled }: AreaProps) {
  const nodes = useReel((s) => s.nodes)
  useReel((s) => s.edges)
  useCameraPresets((s) => s.custom)
  const [mention, setMention] = useState<{ start: number; query: string } | null>(null)
  const [active, setActive] = useState(0)
  const [caret, setCaret] = useState(0)
  const shown = useRef<string | null>(null)
  const linking = useAutoLink((s) => s.on)
  const ups = new Set(upstream(node.id).map((n) => n.id))
  const list = mention ? mentionCandidates(node, nodes, mention.query) : []
  const picks = selectable(list)
  const hits = linking && !mention && (node.type === 'image' || node.type === 'video') ? autoLinks(node) : []
  const value = node.data.prompt
  const ctx = context(node)
  const key = `${value}\u0000${JSON.stringify(ctx)}`
  useEffect(() => { void loadCameraPresets() }, [])
  useLayoutEffect(() => {
    const el = area.current!
    if (shown.current === key) return
    const focused = document.activeElement === el
    const at = focused ? selectionOf(el)?.[0] ?? value.length : 0
    renderPrompt(el, value, ctx)
    shown.current = key
    if (focused) placeCaret(el, Math.min(at, value.length))
  })
  const move = (at: number) => setTimeout(() => { area.current?.focus(); if (area.current) placeCaret(area.current, at) }, 0)
  const replace = (from: number, to: number, text: string) => {
    setPrompt(node, value.slice(0, from) + text + value.slice(to))
    move(from + text.length)
  }
  const track = (text: string, at: number) => {
    const sign = text.lastIndexOf('@', at - 1)
    const query = sign >= 0 ? text.slice(sign + 1, at) : ''
    setMention(sign >= 0 && !/\s/.test(query) ? { start: sign, query } : null)
    setActive(0)
  }
  const edited = () => {
    const el = area.current!
    const max = promptMax(node)
    const text = readPrompt(el)
    const next = max ? text.slice(0, max) : text
    const at = selectionOf(el)?.[0] ?? next.length
    if (next === text) shown.current = `${next}\u0000${JSON.stringify(ctx)}`
    setPrompt(node, next)
    track(next, at)
    setCaret(at)
  }
  const link = (picked: Hit[], from: number) => {
    const at = from + picked.filter((h) => h.start < from).length
    setPrompt(node, applyLinks(value, picked))
    move(at)
  }
  const pick = (target: ReelNode) => {
    if (!mention) return
    replace(mention.start, mention.start + 1 + mention.query.length, `@${target.data.name} `)
    if (!ups.has(target.id)) useReel.getState().link(target.id, node.id)
    setMention(null)
  }
  const selection = () => selectionOf(area.current!) ?? [value.length, value.length]
  return (
    <>
      <div
        ref={area}
        className={`${className} cr-prompt-edit nodrag nopan nowheel`}
        contentEditable={!disabled}
        suppressContentEditableWarning
        role="textbox"
        aria-multiline
        data-empty={!value}
        data-placeholder={hint ?? placeholder(node)}
        onInput={edited}
        onKeyUp={() => setCaret(selection()[0])}
        onMouseUp={() => setCaret(selection()[0])}
        onClick={(e) => {
          const camera = (e.target as HTMLElement).closest<HTMLElement>('.cr-pchip-camera')
          if (!camera || ctx.muted) return
          e.preventDefault()
          useCameraPanel.setState({ node: node.id, replace: Number(camera.dataset.camera) })
        }}
        onPaste={(e) => {
          e.preventDefault()
          const [from, to] = selection()
          replace(from, to, e.clipboardData.getData('text/plain'))
        }}
        onDrop={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (mention && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); setActive(e.key === 'ArrowDown' ? Math.min(active + 1, picks.length - 1) : Math.max(0, active - 1)) }
          else if ((e.key === 'Enter' || e.key === 'Tab') && mention && picks[active]) { e.preventDefault(); pick(picks[active].node) }
          else if (e.key === 'Escape' && mention) { e.stopPropagation(); setMention(null) }
          else if (e.key === 'Tab' && hits.length) {
            e.preventDefault()
            const [from] = selection()
            link(e.shiftKey ? hits : [hits.filter((h) => h.start < from).pop() ?? hits[0]], from)
          }
          // Stop here: the submit can disable this box at once, and the canvas's own Ctrl+Enter would then run the selected node as well.
          else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.stopPropagation(); onSubmit() }
          else if (e.key === 'Enter') {
            e.preventDefault()
            const [from, to] = selection()
            replace(from, to, '\n')
          }
        }}
      />
      <AutoLinkTip hits={hits} caret={caret} />
      {mention && <MentionMenu anchor={area.current} list={list} active={active} onPick={pick} onClose={() => setMention(null)} />}
    </>
  )
}

export function PromptBox({ node, area, onSubmit, hint, disabled }: Omit<AreaProps, 'className'>) {
  const [expanded, setExpanded] = useState(false)
  const big = useRef<HTMLDivElement>(null)
  return (
    <div className="cr-gen-promptwrap">
      <PromptArea node={node} area={area} className="cr-gen-prompt" onSubmit={onSubmit} hint={hint} disabled={disabled} />
      <button className="cr-gen-expand" title={t('gen.expand')} onClick={() => { setExpanded(true); setTimeout(() => big.current?.focus()) }}><IconExpand /></button>
      {expanded && createPortal(
        <div className="cr-dialog-mask" onKeyDown={(e) => { if (e.key === 'Escape') setExpanded(false) }} onPointerDown={(e) => { if (e.target === e.currentTarget) setExpanded(false) }}>
          <div className="cr-dialog cr-prompt-dialog">
            <header>{node.data.name}<button onClick={() => setExpanded(false)}><IconClose size={16} /></button></header>
            <PromptArea node={node} area={big} className="cr-gen-prompt cr-prompt-big" hint={hint} disabled={disabled} onSubmit={() => { setExpanded(false); onSubmit() }} />
          </div>
        </div>,
        document.body,
      )}
    </div>
  )
}
