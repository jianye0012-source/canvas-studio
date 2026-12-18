import { useReactFlow, useStore } from '@xyflow/react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { create } from 'zustand'
import { defaultResolution } from '../../../generation/defaults'

import { deriveOp, label } from '../../../canvas/derive'
import { t } from '../../../platform/i18n'
import { imageDims } from '../../../platform/media'
import { ratioOf } from '../../../generation/models'
import { grows, pixelPads, type Pads } from '../outpaint/op'
import type { ReelNode } from '../../../canvas/store'
import { IconClose } from '../../../ui/icons'
import { Choice, EDIT_COUNTS, EDIT_RESOLUTIONS, QWEN, ratioLabel } from './MaskOptions'
import { closestRatio, EDIT_RATIOS } from './maskEdit'
import { useTool } from '../../mode'
import '../../../styles/image-tools.css'

type Handle = 'tl' | 'tr' | 'bl' | 'br' | 't' | 'b' | 'l' | 'r'

interface OutpaintState {
  w: number
  h: number
  value: string
  ratio: number
  pads: Pads
  resolution: string
  count: number
  dragging: boolean
  set: (part: Partial<Omit<OutpaintState, 'set'>>) => void
}

const ZERO: Pads = { top: 0, right: 0, bottom: 0, left: 0 }
const REQUEST_RATIOS = ['1:1', '9:16', '16:9', '3:4', '4:3', '3:2', '2:3', '4:5', '5:4', '21:9']
const HANDLES: Handle[] = ['tl', 't', 'tr', 'r', 'br', 'b', 'bl', 'l']

const useOutpaint = create<OutpaintState>((set) => ({ w: 0, h: 0, value: 'original', ratio: 1, pads: ZERO, resolution: defaultResolution(), count: 1, dragging: false, set }))

const corner = (h: Handle) => h.length === 2

function ratioPads(ratio: number, aspect: number): Pads {
  const ih = 1 / aspect
  const pw = Math.max(1, ih * ratio)
  const ph = Math.max(ih, 1 / ratio)
  return { top: (ph - ih) / 2, right: (pw - 1) / 2, bottom: (ph - ih) / 2, left: (pw - 1) / 2 }
}

function dragPads(handle: Handle, dx: number, dy: number, s: Pads, keep: number | null, aspect: number): Pads {
  const ih = 1 / aspect
  const p = { ...s }
  if (keep === null || !corner(handle)) {
    if (handle.includes('t')) p.top = Math.max(0, s.top - dy)
    if (handle.includes('b')) p.bottom = Math.max(0, s.bottom + dy)
    if (handle.includes('l')) p.left = Math.max(0, s.left - dx)
    if (handle.includes('r')) p.right = Math.max(0, s.right + dx)
    return p
  }
  const right = handle.includes('r') ? Math.max(0, s.right + dx) : s.right
  const bottom = handle.includes('b') ? Math.max(0, s.bottom + dy) : s.bottom
  const left = handle.includes('l') ? Math.max(0, s.left - dx) : s.left
  const top = handle.includes('t') ? Math.max(0, s.top - dy) : s.top
  const lead = handle.includes('l') ? 'left' : 'right'
  const side = handle.includes('t') ? 'top' : 'bottom'
  const other = side === 'top' ? 'bottom' : 'top'
  const across = lead === 'left' ? 'right' : 'left'
  if (Math.abs(dx) >= Math.abs(dy)) {
    p[lead] = lead === 'left' ? left : right
    p[side] = Math.max(0, (1 + p[lead] + s[across]) / keep - ih - s[other])
  } else {
    p[side] = side === 'top' ? top : bottom
    p[lead] = Math.max(0, (ih + p[side] + s[other]) * keep - 1 - s[across])
  }
  return p
}

export function openOutpaint(node: string, src: string) {
  useOutpaint.setState({ w: 0, h: 0, value: 'original', ratio: 1, pads: ZERO, resolution: defaultResolution(), count: 1, dragging: false })
  useTool.getState().open(node, 'outpaint')
  void imageDims(src).then(([w, h]) => useOutpaint.setState({ w, h, ratio: w / h }))
}

const pct = (v: number) => `${v * 100}%`

const VIEW_TOP = 116
const VIEW_ROOM = 432

export function useOutpaintView() {
  const rf = useReactFlow()
  const id = useTool((s) => (s.tool === 'outpaint' ? s.node : null))
  useEffect(() => {
    const node = id ? rf.getInternalNode(id) : undefined
    const pane = document.querySelector('.react-flow')
    if (!node || !pane) return
    const before = rf.getViewport()
    const { x, y } = node.internals.positionAbsolute
    const w = node.measured.width ?? 1
    const h = node.measured.height ?? 1
    const room = pane.clientHeight - VIEW_ROOM
    const zoom = Math.min((pane.clientWidth - 160) / w, room / h, 1.2) / 2
    void rf.setViewport({ x: pane.clientWidth / 2 - (x + w / 2) * zoom, y: VIEW_TOP + room / 2 - (y + h / 2) * zoom, zoom }, { duration: 300 })
    return () => void rf.setViewport(before, { duration: 300 })
  }, [id, rf])
}

export function OutpaintLayer() {
  const { w, h, value, ratio, pads, dragging, set } = useOutpaint()
  const root = useRef<HTMLDivElement>(null)
  const drag = useRef<{ handle: Handle; x: number; y: number; pads: Pads; k: number } | null>(null)
  if (!w) return null
  const aspect = w / h
  const width = 1 + pads.left + pads.right
  const height = 1 / aspect + pads.top + pads.bottom
  const down = (handle: Handle, e: PointerEvent<HTMLSpanElement>) => {
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { handle, x: e.clientX, y: e.clientY, pads, k: root.current!.getBoundingClientRect().width }
    set({ dragging: true })
  }
  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    set({ pads: dragPads(d.handle, (e.clientX - d.x) / d.k, (e.clientY - d.y) / d.k, d.pads, value === 'custom' ? null : ratio, aspect) })
  }
  const up = () => {
    const d = drag.current
    if (d && (!corner(d.handle) || value === 'custom')) set({ value: 'custom' })
    drag.current = null
    set({ dragging: false })
  }
  return (
    <div ref={root} className="cr-xp nodrag nopan nowheel">
      <div className="cr-xp-frame" style={{ left: pct(-pads.left), top: pct(-pads.top * aspect), width: pct(width), height: pct(height * aspect) }}>
        {dragging && <div className="cr-xp-grid"><i /><i /><i /><i /></div>}
        {HANDLES.map((k) => <span key={k} className={`cr-xp-handle is-${k}`} onPointerDown={(e) => down(k, e)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />)}
      </div>
    </div>
  )
}

export function OutpaintBar({ node }: { node: ReelNode }) {
  const { w, h, value, pads, resolution, count, set } = useOutpaint()
  const close = useTool((s) => s.close)
  const zoom = useStore((s) => s.transform[2])
  const [below, setBelow] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const host = ref.current?.closest('.react-flow__node-toolbar')
    const frame = document.querySelector(`.react-flow__node[data-id="${node.id}"] .cr-xp-frame`)
    setBelow(host && frame ? Math.max(0, frame.getBoundingClientRect().bottom - host.getBoundingClientRect().top + 8) : 0)
  }, [node.id, pads, zoom, w])
  const pick = (v: string) => {
    const r = v === 'original' ? w / h : ratioOf(v)
    set({ value: v, ratio: r, pads: ratioPads(r, w / h) })
  }
  const p = pixelPads(pads, w)
  const go = () => {
    const [tw, th] = [w + p.left + p.right, h + p.top + p.bottom]
    const shape = value === 'original' ? tw / th : ratioOf(value === 'custom' ? closestRatio(tw, th, REQUEST_RATIOS) : value)
    close()
    deriveOp(node, { type: 'outpaint', pads: p, aspect: shape, resolution, count }, label('tools.outpaint'))
  }
  return (
    <div ref={ref} className="cr-xp-bar" style={{ marginTop: below }}>
      <span className="cr-xp-side">
        <button className="cr-xp-close" title={t('tb.close')} onClick={close}><IconClose size={12} /></button>
        <span className="cr-xp-rule" />
        <button className="cr-gen-pick cr-me-chip" disabled>{QWEN}</button>
      </span>
      <span className="cr-xp-side">
        <Choice values={['original', ...EDIT_RATIOS]} value={value} label={ratioLabel} onPick={pick} />
        <Choice values={EDIT_RESOLUTIONS} value={resolution} label={(r) => r} onPick={(r) => set({ resolution: r })} />
        <Choice values={EDIT_COUNTS} value={count} label={(n) => t('me.countN', n)} onPick={(n) => set({ count: n })} />
        <button className="cr-me-go" disabled={!w || !grows(p)} title={w && !grows(p) ? t('xp.noGrowth') : undefined} onClick={go}>{t('tools.generate')}</button>
      </span>
    </div>
  )
}
