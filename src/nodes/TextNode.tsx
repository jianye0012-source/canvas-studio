import { useReactFlow, type NodeProps } from '@xyflow/react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { TopToolbar } from '../canvas/ui/TopToolbar'

import { t } from '../platform/i18n'
import { selectedCount } from '../canvas/derived'
import { BASE } from '../canvas/layout'
import { useReel, type NodeOf } from '../canvas/store'
import { describeImages, describeLinked, textToMusic, textToVideo } from './textActions'
import { pickFiles } from '../ui/files'
import { IconAudio, IconChevronRight, IconImage, IconText, IconVideo } from '../ui/icons'
import { toHtml } from '../storyboard/richtext'
import { FormatBar, RichModal, RichText } from '../storyboard/ui/RichText'
import { Failure, Running } from './JobStatus'
import { NodeShell } from './NodeShell'
import { ImportButton, TextTools } from './TextTools'

function Versions({ node }: { node: NodeOf<'text'> }) {
  const patch = useReel((s) => s.patch)
  const { text } = node.data
  const versions = node.data.versions ?? []
  const at = versions.indexOf(text)
  const list = at < 0 ? [...versions, text] : versions
  const i = at < 0 ? list.length - 1 : at
  const go = (step: number) => patch(node.id, { versions: list, text: list[(i + step + list.length) % list.length] })
  return (
    <div className="cr-pager nodrag">
      <button onClick={() => go(-1)} style={{ transform: 'scaleX(-1)' }}><IconChevronRight /></button>
      <span>{i + 1}/{list.length}</span>
      <button onClick={() => go(1)}><IconChevronRight /></button>
    </div>
  )
}

const MIN_W = 200
const MIN_H = 100

export function TextNode(props: NodeProps<NodeOf<'text'>>) {
  const node = props as unknown as NodeOf<'text'>
  const patch = useReel((s) => s.patch)
  const editor = useRef<HTMLDivElement>(null)
  const { getZoom } = useReactFlow()
  const [writing, setWriting] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [live, setLive] = useState<[number, number] | null>(null)
  const drag = useRef<{ x: number; y: number; w: number; h: number; zoom: number } | null>(null)
  const spot = useRef<{ x: number; y: number } | null>(null)
  const alone = useReel((s) => selectedCount(s.nodes) === 1)
  const empty = !node.data.text && !writing && !node.data.job
  const [w, h] = live ?? node.data.size ?? [BASE, BASE]

  useEffect(() => { if (!props.selected) setWriting(false) }, [props.selected])
  useEffect(() => {
    if (!writing) return
    const el = editor.current!
    el.focus()
    const at = spot.current && document.caretRangeFromPoint(spot.current.x, spot.current.y)
    spot.current = null
    getSelection()!.removeAllRanges()
    if (at && el.contains(at.startContainer)) return getSelection()!.addRange(at)
    getSelection()!.selectAllChildren(el)
    getSelection()!.collapseToEnd()
  }, [writing])
  const write = (e?: { clientX: number; clientY: number }) => {
    if (node.data.job) return
    spot.current = e ? { x: e.clientX, y: e.clientY } : null
    setWriting(true)
  }
  const resized = (e: PointerEvent): [number, number] => {
    const d = drag.current!
    return [Math.max(MIN_W, Math.round(d.w + (e.clientX - d.x) / d.zoom)), Math.max(MIN_H, Math.round(d.h + (e.clientY - d.y) / d.zoom))]
  }

  const describeImage = async () => { if (!describeLinked(node.id)) describeImages(node.id, await pickFiles('image/*', false)) }
  const toVideo = () => textToVideo(node.id)
  const toMusic = () => textToMusic(node.id)

  return (
    <NodeShell node={node} width={w} height={h}>
      <div className={`cr-text-node${writing ? ' nodrag nopan nowheel' : ''}`} style={{ background: node.data.bg }} onDoubleClick={(e) => { if (!writing) write(e) }}>
        {writing
          ? <RichText value={node.data.text} editor={editor} onChange={(text) => patch(node.id, { text })} />
          : <div className="cr-rich cr-text-view" dangerouslySetInnerHTML={{ __html: toHtml(node.data.text) }} />}
      </div>
      <span
        className="cr-memo-grip nodrag nopan"
        onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, w, h, zoom: getZoom() } }}
        onPointerMove={(e) => { if (drag.current) setLive(resized(e)) }}
        onPointerUp={(e) => { if (!drag.current) return; patch(node.id, { size: resized(e) }); drag.current = null; setLive(null) }}
      >
        <svg width="8" height="8" viewBox="0 0 8 8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M7 1L1 7M7 5L5 7" /></svg>
      </span>
      {empty && !node.data.error && (
        <div className="cr-empty cr-text-try">
          <div className="cr-empty-icon"><IconText size={56} /></div>
          <div className="cr-empty-try">{t('node.try')}</div>
          <button className="cr-empty-action nodrag" onClick={() => write()}><IconText size={16} />{t('text.write')}</button>
          <button className="cr-empty-action nodrag" onClick={toVideo}><IconVideo size={16} />{t('text.toVideo')}</button>
          <button className="cr-empty-action nodrag" onClick={() => void describeImage()}><IconImage size={16} />{t('text.describe')}</button>
          <button className="cr-empty-action nodrag" onClick={toMusic}><IconAudio size={16} />{t('text.toMusic')}</button>
          <ImportButton node={node} className="cr-empty-action" />
        </div>
      )}
      {(node.data.versions?.length ?? 0) > 1 && !node.data.job && <Versions node={node} />}
      <Running node={node} />
      <Failure node={node} covered={!empty} />
      {/* mounted only while shown: a hidden NodeToolbar still re-renders on every pan / zoom frame */}
      {!!props.selected && alone && !node.data.job && (
        <TopToolbar offset={40} isVisible className="cr-nt nodrag nopan nowheel">
          {writing && <FormatBar node={node} editor={editor} onExpand={() => setExpanded(true)} />}
          <TextTools node={node} />
        </TopToolbar>
      )}
      {expanded && <RichModal node={node} onClose={() => setExpanded(false)} />}
    </NodeShell>
  )
}
