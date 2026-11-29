import { useReactFlow, type NodeProps } from '@xyflow/react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { TopToolbar } from '../canvas/ui/TopToolbar'

import { t } from '../platform/i18n'
import { BASE, MEMO_HEIGHT } from '../canvas/layout'
import { toHtml } from '../storyboard/richtext'
import { useReel, type NodeOf } from '../canvas/store'
import { IconText } from '../ui/icons'
import { FormatBar, RichText } from '../storyboard/ui/RichText'
import { NodeShell } from './NodeShell'
import '../styles/canvas.css'

const MIN_W = 200
const MIN_H = 100

export function MemoNode(props: NodeProps<NodeOf<'memo'>>) {
  const node = props as unknown as NodeOf<'memo'>
  const patch = useReel((s) => s.patch)
  const { getZoom } = useReactFlow()
  const editor = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; w: number; h: number; zoom: number } | null>(null)
  const [editing, setEditing] = useState(false)
  const [live, setLive] = useState<[number, number] | null>(null)
  const [w, h] = live ?? node.data.size ?? [BASE, MEMO_HEIGHT]

  useEffect(() => { if (!props.selected) setEditing(false) }, [props.selected])
  useEffect(() => {
    if (!editing) return
    const el = editor.current!
    el.focus()
    getSelection()!.selectAllChildren(el)
    getSelection()!.collapseToEnd()
  }, [editing])

  const resized = (e: PointerEvent): [number, number] => {
    const d = drag.current!
    return [Math.max(MIN_W, Math.round(d.w + (e.clientX - d.x) / d.zoom)), Math.max(MIN_H, Math.round(d.h + (e.clientY - d.y) / d.zoom))]
  }

  return (
    <NodeShell node={node} width={w} height={h}>
      <div className={`cr-memo${editing ? ' is-editing nodrag nopan nowheel' : ''}`} style={{ background: node.data.bg }} onDoubleClick={() => setEditing(true)}>
        {editing
          ? <RichText value={node.data.text} editor={editor} onChange={(text) => patch(node.id, { text })} />
          : node.data.text
            ? <div className="cr-rich cr-memo-view" dangerouslySetInnerHTML={{ __html: toHtml(node.data.text) }} />
            : <div className="cr-memo-empty"><span>{t('memo.placeholder')}</span><IconText size={72} /></div>}
      </div>
      <span
        className="cr-memo-grip nodrag nopan"
        onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, w, h, zoom: getZoom() } }}
        onPointerMove={(e) => { if (drag.current) setLive(resized(e)) }}
        onPointerUp={(e) => { if (!drag.current) return; patch(node.id, { size: resized(e) }); drag.current = null; setLive(null) }}
      >
        <svg width="8" height="8" viewBox="0 0 8 8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M7 1L1 7M7 5L5 7" /></svg>
      </span>
      {editing && (
        <TopToolbar offset={40} isVisible className="cr-nt nodrag nopan nowheel">
          <FormatBar node={node} editor={editor} />
        </TopToolbar>
      )}
    </NodeShell>
  )
}
