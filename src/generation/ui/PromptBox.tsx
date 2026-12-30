import { useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent, type RefObject } from 'react'

import { REF_MIME } from '../../canvas/refDrag'
import { promptSignature } from '../../canvas/derived'
import { cameraName, camerasDeferred, loadCameraPresets, syncCameras, useCameraPanel, useCameraPresets } from '../cameraPresets'
import { t } from '../../platform/i18n'
import { likeOf, isSpeech } from '../models'
import { readsPrompt } from '../../tools/ops'
import { currentOutput, isEdit, isKind, nodeById, upstream, useReel, type ReelNode } from '../../canvas/store'
import { pickCandidate } from '../../library/assetPick'
import type { MediaAsset } from '../../library/assets'
import { AssetPickDialog } from '../../library/ui/AssetPickDialog'
import { IconCollapse, IconExpand } from '../../ui/icons'
import { toast } from '../../ui/Toast'
import { accepted } from '../refs'
import { addRef } from './pick'
import { applyLinks, autoLinks, useAutoLink, type Hit } from '../autoLink'
import { AutoLinkTip } from './AutoLink'
import { toggleExpanded, useExpanded } from './ExpandedPanel'
import { MentionMenu } from './Mentions'
import { presetOf, usePresetMenu } from './PresetPicker'
import { chipSpan, offsetAt, placeCaret, readPrompt, renderPrompt, selectionOf, type PromptContext } from './promptDom'
import { record, redo, undo, undoState, type Step } from './promptUndo'
import '../../styles/generation.css'

const CHIP_MIME = 'application/x-reel-chip'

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

export const mentionable = (n: ReelNode) => !!n.data.name.trim() && ['image', 'video', 'audio', 'text'].includes(n.type!)

function context(node: ReelNode): PromptContext {
  const mentions = upstream(node.id).filter(mentionable)
  return {
    mentions: mentions.map((n) => ({ name: n.data.name, kind: n.type!, thumb: n.type === 'image' ? currentOutput(n) ?? undefined : undefined })),
    cameras: camerasOf(node).map(cameraName),
    muted: node.type === 'video' && camerasDeferred(node.data.settings.mode),
  }
}

interface AreaProps { node: ReelNode; area: RefObject<HTMLDivElement | null>; className: string; onSubmit: () => void; hint?: string; disabled?: boolean }

function PromptArea({ node, area, className, onSubmit, hint, disabled }: AreaProps) {
  useReel((s) => promptSignature(s.nodes, s.edges))
  useCameraPresets((s) => s.custom)
  const [mention, setMention] = useState<{ span: [number, number]; swap: boolean } | null>(null)
  const [caret, setCaret] = useState(0)
  const [assetsAt, setAssetsAt] = useState<[number, number] | null>(null)
  const shown = useRef<string | null>(null)
  const steps = useRef(undoState())
  const linking = useAutoLink((s) => s.on)
  const ups = new Set(upstream(node.id).map((n) => n.id))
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
  const commit = (next: string, at: number, typing = false) => {
    record(steps.current, { value, caret }, { value: next, caret: at }, typing, Date.now())
    setPrompt(node, next)
  }
  const replace = (from: number, to: number, text: string) => {
    commit(value.slice(0, from) + text + value.slice(to), from + text.length)
    move(from + text.length)
  }
  const restore = (step?: Step) => {
    if (!step) return
    shown.current = null
    setPrompt(node, step.value)
    move(step.caret)
  }
  const edited = () => {
    const el = area.current!
    const raw = readPrompt(el)
    const at = selectionOf(el)?.[0] ?? raw.length
    const next = raw[at - 1] === '＠' ? `${raw.slice(0, at - 1)}@${raw.slice(at)}` : raw
    if (node.type === 'image' && !node.data.op && next === '/') {
      shown.current = null
      setPrompt(node, '')
      return usePresetMenu.setState({ node: node.id })
    }
    if (next === raw) shown.current = `${next}\u0000${JSON.stringify(ctx)}`
    commit(next, at, true)
    if (next !== raw) move(at)
    if (next[at - 1] === '@' && next.length > value.length) setMention({ span: [at - 1, at], swap: false })
    setCaret(at)
  }
  const link = (picked: Hit[], from: number) => {
    const at = from + picked.filter((h) => h.start < from).length
    commit(applyLinks(value, picked), at)
    move(at)
  }
  const pick = (target: ReelNode) => {
    if (!mention) return
    replace(mention.span[0], mention.span[1], mention.swap ? `@${target.data.name}` : `@${target.data.name} `)
    if (!ups.has(target.id)) useReel.getState().link(target.id, node.id)
    setMention(null)
  }
  const refer = (list: MediaAsset[]) => {
    const span = assetsAt!
    setAssetsAt(null)
    const chips = list.flatMap((a) => {
      const c = pickCandidate(a)
      const id = c && addRef(nodeById(node.id)!, c.src, c.kind, a.name || a.items[0].data.name || '', undefined, a.items[0].data)
      const name = id ? nodeById(id)?.data.name.trim() : undefined
      return id ? [name ? `@${name}` : ''] : []
    })
    const failed = list.length - chips.length
    if (failed) toast(t(chips.length ? 'massets.refPartial' : 'massets.refFailed', chips.length, failed), true)
    const text = chips.filter(Boolean).join(' ')
    if (text) replace(span[0], span[1], `${span[0] && !/\s/.test(value[span[0] - 1]) ? ' ' : ''}${text} `)
  }
  const closeMention = () => {
    if (mention && !mention.swap) setTimeout(() => { if (area.current && document.activeElement === area.current) placeCaret(area.current, mention.span[1]) })
    setMention(null)
  }
  const selection = () => selectionOf(area.current!) ?? [value.length, value.length]
  const copy = (e: ClipboardEvent, cut: boolean) => {
    const [from, to] = selection()
    if (from === to) return
    e.preventDefault()
    e.clipboardData.setData('text/plain', value.slice(from, to))
    if (cut) replace(from, to, '')
  }
  const leading = !!node.data.op && !isEdit(node) && readsPrompt(node.data.op)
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
          const target = e.target as HTMLElement
          const swap = target.closest<HTMLElement>('.cr-pchip-swap')
          if (swap) {
            e.preventDefault()
            return setMention({ span: chipSpan(e.currentTarget, swap.closest<HTMLElement>('.cr-pchip')!), swap: true })
          }
          const camera = target.closest<HTMLElement>('.cr-pchip-camera')
          if (!camera || ctx.muted) return
          e.preventDefault()
          useCameraPanel.setState({ node: node.id, replace: Number(camera.dataset.camera) })
        }}
        onCopy={(e) => copy(e, false)}
        onCut={(e) => copy(e, true)}
        onPaste={(e) => {
          e.preventDefault()
          const [from, to] = selection()
          replace(from, to, e.clipboardData.getData('text/plain'))
        }}
        onDragStart={(e) => {
          const chip = (e.target as HTMLElement).closest?.<HTMLElement>('.cr-pchip-mention')
          if (!chip) return
          e.stopPropagation()
          e.dataTransfer.effectAllowed = 'move'
          e.dataTransfer.setData(CHIP_MIME, JSON.stringify(chipSpan(e.currentTarget, chip)))
        }}
        onDragOver={(e) => {
          const types = e.dataTransfer.types
          if (types.includes(REF_MIME) || types.includes(CHIP_MIME) || types.includes('text/plain')) { e.preventDefault(); e.stopPropagation() }
        }}
        onDrop={(e) => {
          e.preventDefault()
          const at = offsetAt(e.currentTarget, e.clientX, e.clientY) ?? value.length
          const chip = e.dataTransfer.getData(CHIP_MIME)
          if (chip) {
            e.stopPropagation()
            const [from, to] = JSON.parse(chip) as [number, number]
            if (at >= from && at <= to) return
            const rest = value.slice(0, from) + value.slice(to)
            const into = at > to ? at - (to - from) : at
            const token = value.slice(from, to)
            commit(rest.slice(0, into) + token + rest.slice(into), into + token.length)
            return move(into + token.length)
          }
          const dropped = upstream(node.id).find((n) => n.id === e.dataTransfer.getData(REF_MIME))
          if (dropped) {
            if (!mentionable(dropped)) return
            e.stopPropagation()
            return replace(at, at, `@${dropped.data.name} `)
          }
          const text = e.dataTransfer.getData('text/plain')
          if (!text) return
          e.stopPropagation()
          replace(at, at, text)
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          const mod = (e.ctrlKey || e.metaKey) && !e.altKey
          const [from, to] = selection()
          if (mod && (e.key === 'z' || e.key === 'Z' || e.key === 'y' || e.key === 'Y')) {
            e.preventDefault()
            e.stopPropagation()
            const now = { value, caret: from }
            restore(e.key.toLowerCase() === 'y' || e.shiftKey ? redo(steps.current, now) : undo(steps.current, now))
          }
          else if (leading && ((e.key === 'Backspace' && from === 0 && to === 0) || (e.key === 'Delete' && !value))) {
            e.preventDefault()
            e.stopPropagation()
            useReel.getState().patch(node.id, { op: undefined })
          }
          else if (e.key === 'Tab' && hits.length) {
            e.preventDefault()
            link(e.shiftKey ? hits : [hits.filter((h) => h.start < from).pop() ?? hits[0]], from)
          }
          // Stop here: the submit can disable this box at once, and the canvas's own Ctrl+Enter would then run the selected node as well.
          else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.stopPropagation(); onSubmit() }
          else if (e.key === 'Enter') {
            e.preventDefault()
            replace(from, to, '\n')
          }
        }}
      />
      <AutoLinkTip hits={hits} caret={caret} />
      {mention && (
        <MentionMenu anchor={area.current} target={node} onPick={pick} onClose={closeMention}
          onAssets={!mention.swap && accepted(node).length ? () => { setAssetsAt(mention.span); setMention(null) } : undefined} />
      )}
      {assetsAt && <AssetPickDialog target={node.id} onConfirm={refer} onClose={() => setAssetsAt(null)} />}
    </>
  )
}

export function PromptBox({ node, area, onSubmit, hint, disabled }: Omit<AreaProps, 'className'>) {
  const expanded = useExpanded((s) => s.node === node.id)
  return (
    <div className="cr-gen-promptwrap">
      <PromptArea node={node} area={area} className="cr-gen-prompt" onSubmit={onSubmit} hint={hint} disabled={disabled} />
      <button className="cr-gen-expand" title={t(expanded ? 'gen.collapse' : 'gen.expand')} onClick={() => toggleExpanded(node.id)}>{expanded ? <IconCollapse /> : <IconExpand />}</button>
    </div>
  )
}
