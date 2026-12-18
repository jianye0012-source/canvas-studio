import { useEffect, useState, type ReactNode } from 'react'
import { create } from 'zustand'
import { useShallow } from 'zustand/shallow'

import { deriveOp } from '../../canvas/derive'
import { upstream, useReel, type ReelNode } from '../../canvas/store'
import { download } from '../../platform/download'
import { t } from '../../platform/i18n'
import { imageDims, videoDims } from '../../platform/media'
import { IconDownload, IconExpand } from '../../ui/icons'
import { playback } from '../../nodes/VideoPlayer'
import { Lightbox } from '../../ui/Lightbox'
import { useTool } from '../mode'
import { opOutput } from '../ops'
import { hasAudio } from '../video/matting/graph'
import { SubjectSync } from '../video/ui/SubjectSync'
import { Btn, IconBtn, Sep, Split, type Item } from './Bar'
import { LAYOUTS, type SplitSpec } from './layouts'
import { itemsIn, type BarCtx, type BarKind, type Entry } from './tools'
import { arranged, loadToolbarPrefs, useToolbarPrefs } from '../toolbarPrefs'
import { CustomizeBar } from './CustomizeBar'

const IconCustomize = () => (
  <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
    <path d="M3.5 6h7M14.5 6h2M3.5 14h2M9.5 14h7M12.5 4v4M7.5 12v4" />
  </svg>
)

const useRemembered = create<Record<string, number>>(() => ({}))

function useFacts(kind: string, src: string) {
  const [dims, setDims] = useState<[number, number] | null>(null)
  const [meta, setMeta] = useState<[number, number, number]>([0, 0, 0])
  const [audio, setAudio] = useState<boolean | null>(null)
  useEffect(() => {
    if (kind !== 'image') return
    let live = true
    imageDims(src).then((d) => { if (live) setDims(d) }, () => setDims(null))
    return () => { live = false }
  }, [kind, src])
  useEffect(() => {
    if (kind !== 'video') return
    // a video node without a readable result has no facts to show
    if (src) videoDims(src).then(setMeta, () => setMeta([0, 0, 0]))
    setAudio(null)
    hasAudio(src).then(setAudio, () => setAudio(false))
  }, [kind, src])
  return { dims, meta, audio }
}

function SplitSlot({ slot, spec, shown }: { slot: string; spec: SplitSpec; shown: [Entry, Item][] }) {
  const remembered = useRemembered((s) => s[slot])
  if (!shown.length) return null
  const items = shown.map(([e, i]) => (e.primary && spec.remember !== undefined ? { ...i, act: () => { useRemembered.setState({ [slot]: e.order }); i.act() } } : i))
  if (spec.remember !== undefined) {
    const face = items[shown.findIndex(([e]) => e.order === (remembered ?? spec.remember))]
    return <Split icon={face.icon} label={face.label} title={face.title} onPrimary={() => { if (!face.disabled) face.act() }} items={items} />
  }
  const primary = spec.primary === undefined ? undefined : shown.find(([e]) => e.order === spec.primary)?.[1].act
  return <Split icon={spec.icon} label={spec.label && t(spec.label)} title={spec.title && t(spec.title)} onPrimary={primary} items={items} />
}

export function useBarCtx(node: ReelNode, src: string, show: BarCtx['show'], open: BarCtx['open'], derive: BarCtx['derive']): BarCtx {
  const running = useReel(useShallow((s) => s.nodes.filter((n) => n.data.job && n.data.op && upstream(n.id).some((u) => u.id === node.id)).map((n) => n.data.op!.type)))
  return { node, src, running, show, open, derive, ...useFacts(node.type, src) }
}

export function Toolbar({ node, src }: { node: ReelNode; src: string }) {
  const kind = node.type as BarKind
  const open = useTool((s) => s.open)
  const [overlay, show] = useState<ReactNode>(null)
  const ctx = useBarCtx(node, src, show, (tool) => open(node.id, tool), (op, name, start = false) => deriveOp(node, op, name, opOutput(op), start))
  const prefs = useToolbarPrefs((s) => s.prefs[kind])
  useEffect(() => { void loadToolbarPrefs() }, [])
  return (
    <>
      {kind !== 'audio' && <SubjectSync node={node} />}
      {arranged(LAYOUTS[kind], prefs).map((s, i) => {
        if (s === 'sep' || s === 'tall') return <Sep key={i} tall={s === 'tall'} />
        const shown = itemsIn(kind, s.slot, ctx)
        if (s.split) return <SplitSlot key={s.slot} slot={`${kind}.${s.slot}`} spec={s.split} shown={shown} />
        return shown.map(([e, item]) => (s.icons
          ? <IconBtn key={`${s.slot}${e.order}`} icon={item.icon!} title={item.label} disabled={item.disabled} onClick={item.act} />
          : <Btn key={`${s.slot}${e.order}`} icon={item.icon} label={item.label} title={item.title} disabled={item.disabled} onClick={item.act} />))
      })}
      <IconBtn icon={<IconDownload />} title={t('tools.download')} onClick={() => download(src)} />
      {kind !== 'audio' && <IconBtn icon={<IconExpand />} title={t('tools.fullscreen')} onClick={() => {
        const card = document.querySelector<HTMLVideoElement>(`.react-flow__node[data-id="${node.id}"] video`)
        card?.pause()
        const resume = (time: number) => {
          playback.set(node.id, { ...playback.get(node.id), time })
          if (card) card.currentTime = time
        }
        show(<Lightbox src={src} kind={kind} list={node.data.outputs} startAt={card?.currentTime ?? playback.get(node.id)?.time} onTime={resume} onClose={() => show(null)} />)
      }} />}
      <IconBtn icon={<IconCustomize />} title={t('tbc.title')} onClick={() => show(<CustomizeBar kind={kind} onClose={() => show(null)} />)} />
      {overlay}
    </>
  )
}
