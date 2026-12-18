import { useEffect, useRef, useState, type PointerEvent } from 'react'

import { t } from '../platform/i18n'
import { currentOutput, upstream, useReel, type NodeOf } from '../canvas/store'
import { stroke } from '../ui/icons'
import '../styles/media-overlay.css'

const IconCompare = () => stroke(14, <path d="M10 3v14M4 5h4v10H4zM12 5h4v10h-4" />)

export function CompareOriginal({ node, src }: { node: NodeOf<'image' | 'video' | 'audio'>; src: string }) {
  const [on, setOn] = useState(false)
  const [at, setAt] = useState(50)
  const box = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const op = node.data.op
  useReel((s) => s.edges)
  const source = upstream(node.id).find((n) => n.type === 'image')
  const original = op?.type === 'upscale' ? op.image ?? (source && currentOutput(source)) ?? undefined : undefined
  const shown = !!original && original !== src && node.type === 'image' && !node.data.job
  useEffect(() => {
    if (!on) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOn(false) }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [on])
  useEffect(() => { if (!node.selected) setOn(false) }, [node.selected])
  if (!shown) return null
  const follow = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    setAt(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)))
  }
  return (
    <>
      {on && (
        <div
          ref={box}
          className="cr-compare nodrag nopan"
          onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); dragging.current = true; follow(e) }}
          onPointerMove={(e) => { if (dragging.current) follow(e) }}
          onPointerUp={() => { dragging.current = false }}
        >
          <img src={original} draggable={false} style={{ clipPath: `inset(0 ${100 - at}% 0 0)` }} />
          <span className="cr-compare-line" style={{ left: `${at}%` }} />
          <b>{t('compare.original')}</b>
        </div>
      )}
      {node.selected && <button className={`cr-compare-btn nodrag${on ? ' is-on' : ''}`} title={t('compare.toggle')} onClick={(e) => { e.stopPropagation(); setOn(!on) }}><IconCompare /></button>}
    </>
  )
}
