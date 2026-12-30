import { useReactFlow, useStore, ViewportPortal, type XYPosition } from '@xyflow/react'
import { useRef, useState, type PointerEvent } from 'react'

import { admitLink } from '../../generation/refs'
import type { Kind } from '../../generation/models'
import { t } from '../../platform/i18n'
import { generateFrom, loose } from '../selectionOps'
import { useReel, type ReelNode } from '../store'
import { IconPlus, KIND_ICONS } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import '../../styles/links.css'

const PAD = 12
const FROM: Kind[] = ['text', 'image', 'video', 'audio']

interface Box { x: number; y: number; w: number; h: number }

export function linkAllTo(sources: ReelNode[], target: string): number {
  const { edges, link } = useReel.getState()
  let made = 0
  for (const n of sources) {
    if (n.id === target || edges.some((e) => e.source === n.id && e.target === target) || !admitLink(n.id, target)) continue
    link(n.id, target)
    made++
  }
  return made
}

export function SelectionFrame({ nodes }: { nodes: ReelNode[] }) {
  const rf = useReactFlow()
  const zoom = useStore((s) => s.transform[2])
  const moving = useRef<{ x: number; y: number; start: Map<string, XYPosition> } | null>(null)
  const frame = useRef(0)
  const pending = useRef<{ x: number; y: number } | null>(null)
  const pull = useRef<{ x: number; y: number; at: number; dragging: boolean } | null>(null)
  const [pointer, setPointer] = useState<XYPosition | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; flow?: XYPosition } | null>(null)
  const [spot, setSpot] = useState<HTMLSpanElement | null>(null)
  const ids = new Set(nodes.map((n) => n.id))
  const top = nodes.filter((n) => !n.parentId || !ids.has(n.parentId))
  const boxes = top.flatMap((n): Box[] => {
    const inner = rf.getInternalNode(n.id)
    const { width, height } = inner?.measured ?? {}
    return inner && width && height ? [{ ...inner.internals.positionAbsolute, w: width, h: height }] : []
  })
  if (boxes.length < 2) return null
  const x = Math.min(...boxes.map((b) => b.x)) - PAD
  const y = Math.min(...boxes.map((b) => b.y)) - PAD
  const w = Math.max(...boxes.map((b) => b.x + b.w)) + PAD - x
  const h = Math.max(...boxes.map((b) => b.y + b.h)) + PAD - y
  const sources = loose(nodes)

  const grab = (e: PointerEvent) => {
    if (e.button !== 0 || e.target !== e.currentTarget) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    moving.current = { x: e.clientX, y: e.clientY, start: new Map(top.map((n) => [n.id, n.position])) }
  }
  // a pointer can move several times between two frames: one canvas write per frame is enough to keep up
  const flushMove = () => {
    frame.current = 0
    const m = moving.current
    const at = pending.current
    pending.current = null
    if (!m || !at) return
    const [dx, dy] = [(at.x - m.x) / zoom, (at.y - m.y) / zoom]
    const { nodes: all, edges, setGraph } = useReel.getState()
    setGraph(all.map((n) => (m.start.has(n.id) ? { ...n, position: { x: m.start.get(n.id)!.x + dx, y: m.start.get(n.id)!.y + dy } } : n)), edges)
  }
  const drag = (e: PointerEvent) => {
    if (!moving.current) return
    pending.current = { x: e.clientX, y: e.clientY }
    if (!frame.current) frame.current = requestAnimationFrame(flushMove)
  }
  const stopMove = () => {
    cancelAnimationFrame(frame.current)
    flushMove()
    moving.current = null
  }

  const press = (e: PointerEvent) => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    pull.current = { x: e.clientX, y: e.clientY, at: Date.now(), dragging: false }
  }
  const stretch = (e: PointerEvent) => {
    const p = pull.current
    if (!p) return
    if (!p.dragging && Math.hypot(e.clientX - p.x, e.clientY - p.y) >= 10) p.dragging = true
    if (p.dragging) setPointer(rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }))
  }
  const release = (e: PointerEvent) => {
    const p = pull.current
    pull.current = null
    setPointer(null)
    if (!p) return
    if (!p.dragging) {
      if (Date.now() - p.at < 300) setMenu(menu ? null : { x: e.clientX, y: e.clientY })
      return
    }
    const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.react-flow__node')?.dataset.id
    if (hit && !ids.has(hit)) return void linkAllTo(sources, hit)
    if (!hit) setMenu({ x: e.clientX, y: e.clientY, flow: rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }) })
  }
  const make = (kind: Kind) => {
    const at = menu?.flow
    setMenu(null)
    generateFrom(kind, sources, at)
  }

  return (
    <>
      <ViewportPortal>
        <div
          className="cr-sel-frame nodrag"
          style={{ transform: `translate(${x}px, ${y}px)`, width: w, height: h }}
          onPointerDown={grab}
          onPointerMove={drag}
          onPointerUp={stopMove}
          onPointerCancel={stopMove}
        >
          <button
            className="cr-sel-plus"
            title={t('selectionOps.generateTip')}
            style={{ transform: `translate(50%, -50%) scale(${1 / zoom})` }}
            onPointerDown={press}
            onPointerMove={stretch}
            onPointerUp={release}
            onPointerCancel={() => { pull.current = null; setPointer(null) }}
          ><IconPlus size={16} /></button>
        </div>
        {pointer && (
          <svg className="cr-sel-lines">
            {boxes.map((b, i) => <path key={i} d={`M ${b.x + b.w},${b.y + b.h / 2} L ${pointer.x},${pointer.y}`} />)}
          </svg>
        )}
      </ViewportPortal>
      {menu && <span ref={setSpot} className="cr-sel-spot" style={{ left: menu.x, top: menu.y }} />}
      <Popover anchor={spot} open={!!menu && !!spot} onClose={() => setMenu(null)} placement="bottom" className="cr-menu">
        {FROM.map((kind) => {
          const Icon = KIND_ICONS[kind]
          return <button key={kind} className="cr-menu-item" onClick={() => make(kind)}><Icon size={14} />{t(`node.${kind}`)}</button>
        })}
      </Popover>
    </>
  )
}
