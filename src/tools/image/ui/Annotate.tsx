import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { create } from 'zustand'

import { derive } from '../../../canvas/derive'
import { t } from '../../../platform/i18n'
import { loadImage, uploadCanvas } from '../../../platform/media'
import type { ReelNode } from '../../../canvas/store'
import { canPickColor, pickScreenColor } from '../../../ui/eyeDropper'
import { IconArrow, IconClose, IconDropper, IconRedo, IconType, IconUndo } from '../../../ui/icons'
import { IconBox, IconPen } from '../../ui/icons'
import { IconBtn, Sep } from '../../ui/Bar'
import { useTool, useUndoKeys } from '../../mode'

type Kind = 'pen' | 'arrow' | 'box' | 'text'
type Pt = [number, number]
type Grip = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'
interface Rect { x: number; y: number; w: number; h: number }
interface Shape { id: number; kind: Kind; color: string; width: number; points: Pt[]; text?: string; size?: number }

const UNIT = 1000
const HISTORY = 30
const TEXT_PX = 22
const TEXT_RANGE = [10, 240]
const LEADING = 1.25
const REACH = 8
const TAP_MS = 320
const GRIPS: Grip[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']

interface AnnotState {
  shapes: Shape[]
  past: Shape[][]
  future: Shape[][]
  sel: number | null
  kind: Kind
  color: string
  width: number
  set: (part: Partial<Omit<AnnotState, 'set'>>) => void
}

const useAnnot = create<AnnotState>((set) => ({ shapes: [], past: [], future: [], sel: null, kind: 'pen', color: '#ff0000', width: 10, set }))

let serial = 0

function push(next: Shape[]) {
  const { shapes, past, set } = useAnnot.getState()
  set({ shapes: next, past: [...past, shapes].slice(-HISTORY), future: [] })
}

function undoShape() {
  const { shapes, past, future, set } = useAnnot.getState()
  if (past.length) set({ shapes: past[past.length - 1], past: past.slice(0, -1), future: [...future, shapes], sel: null })
}

function redoShape() {
  const { shapes, past, future, set } = useAnnot.getState()
  if (future.length) set({ shapes: future[future.length - 1], future: future.slice(0, -1), past: [...past, shapes], sel: null })
}

const COLORS = ['#ffcc00', '#ff7a00', '#ff2d55', '#ff0000', '#8e5cff', '#3a86ff', '#ffffff']
const KINDS: [Kind, typeof IconPen][] = [['pen', IconPen], ['arrow', IconArrow], ['box', IconBox], ['text', IconType]]

const font = (size: number) => `600 ${size}px sans-serif`

let ruler: CanvasRenderingContext2D | null = null

function boxOf(s: Shape): Rect {
  const [x, y] = s.points[0]
  if (s.kind === 'text') {
    ruler ??= document.createElement('canvas').getContext('2d')!
    ruler.font = font(s.size!)
    const lines = s.text!.split('\n')
    return { x, y, w: Math.max(...lines.map((l) => ruler!.measureText(l).width)), h: lines.length * s.size! * LEADING }
  }
  const xs = s.points.map((q) => q[0])
  const ys = s.points.map((q) => q[1])
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
}

function reach(p: Pt, a: Pt, b: Pt): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const t = dx || dy ? Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))) : 0
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
}

function hits(s: Shape, p: Pt, slack: number): boolean {
  const r = boxOf(s)
  if (s.kind === 'text') return p[0] >= r.x - slack && p[0] <= r.x + r.w + slack && p[1] >= r.y - slack && p[1] <= r.y + r.h + slack
  const path: Pt[] = s.kind === 'box' ? [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h], [r.x, r.y]] : s.points
  return path.slice(1).some((q, i) => reach(p, path[i], q) <= slack + s.width / 2)
}

const gripAt = (r: Rect, g: Grip): Pt => [
  g.includes('w') ? r.x : g.includes('e') ? r.x + r.w : r.x + r.w / 2,
  g.includes('n') ? r.y : g.includes('s') ? r.y + r.h : r.y + r.h / 2,
]

function stretch(r: Rect, g: Grip, p: Pt): Rect {
  let [x0, y0, x1, y1] = [r.x, r.y, r.x + r.w, r.y + r.h]
  if (g.includes('w')) x0 = Math.min(p[0], x1 - 1)
  if (g.includes('e')) x1 = Math.max(p[0], x0 + 1)
  if (g.includes('n')) y0 = Math.min(p[1], y1 - 1)
  if (g.includes('s')) y1 = Math.max(p[1], y0 + 1)
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

function resized(s: Shape, from: Rect, to: Rect, g: Grip, px: number): Shape {
  if (s.kind === 'text') {
    const size = Math.min(TEXT_RANGE[1] * px, Math.max(TEXT_RANGE[0] * px, s.size! * (g === 'e' || g === 'w' ? to.w / from.w : to.h / from.h)))
    const k = size / s.size!
    return { ...s, size, points: [[g.includes('w') ? from.x + from.w * (1 - k) : from.x, g.includes('n') ? from.y + from.h * (1 - k) : from.y]] }
  }
  return { ...s, points: s.points.map(([x, y]): Pt => [to.x + (from.w ? (x - from.x) / from.w : 0) * to.w, to.y + (from.h ? (y - from.y) / from.h : 0) * to.h]) }
}

function drawShapes(g: CanvasRenderingContext2D, shapes: Shape[], k: number) {
  g.lineCap = 'round'
  g.lineJoin = 'round'
  for (const s of shapes) {
    g.strokeStyle = s.color
    g.fillStyle = s.color
    g.lineWidth = s.width * k
    const [a, b] = [s.points[0], s.points[s.points.length - 1]]
    g.beginPath()
    if (s.kind === 'text') {
      g.font = font(s.size! * k)
      g.textBaseline = 'top'
      s.text!.split('\n').forEach((line, i) => g.fillText(line, a[0] * k, (a[1] + i * s.size! * LEADING) * k))
      continue
    }
    if (s.kind === 'box') g.strokeRect(a[0] * k, a[1] * k, (b[0] - a[0]) * k, (b[1] - a[1]) * k)
    if (s.kind === 'pen') {
      s.points.forEach(([x, y], i) => (i ? g.lineTo(x * k, y * k) : g.moveTo(x * k, y * k)))
      g.stroke()
    }
    if (s.kind === 'arrow') {
      const angle = Math.atan2(b[1] - a[1], b[0] - a[0])
      const head = Math.max(14, s.width * 4) * k
      g.moveTo(a[0] * k, a[1] * k)
      g.lineTo(b[0] * k, b[1] * k)
      g.stroke()
      g.beginPath()
      g.moveTo(b[0] * k, b[1] * k)
      g.lineTo(b[0] * k - head * Math.cos(angle - 0.45), b[1] * k - head * Math.sin(angle - 0.45))
      g.lineTo(b[0] * k - head * Math.cos(angle + 0.45), b[1] * k - head * Math.sin(angle + 0.45))
      g.closePath()
      g.fill()
    }
  }
}

function drawFrame(g: CanvasRenderingContext2D, r: Rect, k: number) {
  g.save()
  g.strokeStyle = '#3b82f6'
  g.lineWidth = devicePixelRatio
  g.setLineDash([4 * devicePixelRatio, 3 * devicePixelRatio])
  g.strokeRect(r.x * k, r.y * k, r.w * k, r.h * k)
  g.setLineDash([])
  g.fillStyle = '#ffffff'
  for (const grip of GRIPS) {
    const [x, y] = gripAt(r, grip)
    g.beginPath()
    g.arc(x * k, y * k, 4.5 * devicePixelRatio, 0, Math.PI * 2)
    g.fill()
    g.stroke()
  }
  g.restore()
}

type Drag =
  | { mode: 'draw' }
  | { mode: 'move'; base: Shape; start: Pt }
  | { mode: 'resize'; base: Shape; from: Rect; grip: Grip }

interface Note { id?: number; at: Pt; text: string; size: number; color: string }

export function AnnotateLayer() {
  const { shapes, sel, kind, color, width, set } = useAnnot()
  const canvas = useRef<HTMLCanvasElement>(null)
  const drag = useRef<Drag | null>(null)
  const draft = useRef<Shape | null>(null)
  const tap = useRef({ id: 0, at: 0 })
  const [note, setNote] = useState<Note | null>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const opened = useRef(0)
  // the click that opens a note ends on the canvas node, which takes the focus: give it back to the note once the click settles
  useEffect(() => {
    if (!note) return
    const id = requestAnimationFrame(() => { input.current?.focus(); if (note.id) input.current?.select() })
    return () => cancelAnimationFrame(id)
  }, [!!note])

  const paint = () => {
    const c = canvas.current!
    c.width = Math.round(c.clientWidth * devicePixelRatio)
    c.height = Math.round(c.clientHeight * devicePixelRatio)
    const g = c.getContext('2d')!
    const now = useAnnot.getState()
    const live = draft.current
    const list = now.shapes.filter((s) => s.id !== note?.id).map((s) => (s.id === live?.id ? live : s))
    if (live && !list.includes(live)) list.push(live)
    drawShapes(g, list, c.width / UNIT)
    const picked = list.find((s) => s.id === now.sel)
    if (picked) drawFrame(g, boxOf(picked), c.width / UNIT)
  }
  useEffect(paint, [shapes, sel, note?.id])
  useUndoKeys(undoShape, redoShape)

  const scale = () => UNIT / canvas.current!.getBoundingClientRect().width
  const local = (e: PointerEvent): Pt => {
    const r = canvas.current!.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * UNIT, ((e.clientY - r.top) / r.width) * UNIT]
  }
  const edit = (next: Note) => {
    opened.current = performance.now()
    setNote(next)
  }
  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    e.stopPropagation()
    if (note) {
      e.preventDefault()
      return place()
    }
    const p = local(e)
    const slack = REACH * scale()
    const all = useAnnot.getState().shapes
    const picked = all.find((s) => s.id === sel)
    const grip = picked && GRIPS.find((g) => Math.hypot(gripAt(boxOf(picked), g)[0] - p[0], gripAt(boxOf(picked), g)[1] - p[1]) <= slack)
    if (picked && grip) {
      e.currentTarget.setPointerCapture(e.pointerId)
      drag.current = { mode: 'resize', base: picked, from: boxOf(picked), grip }
      return
    }
    const hit = all.filter((s) => hits(s, p, slack)).pop()
    if (hit) {
      e.preventDefault()
      const again = hit.kind === 'text' && tap.current.id === hit.id && performance.now() - tap.current.at < TAP_MS
      tap.current = { id: hit.id, at: performance.now() }
      set({ sel: hit.id })
      if (again) return edit({ id: hit.id, at: hit.points[0], text: hit.text!, size: hit.size!, color: hit.color })
      e.currentTarget.setPointerCapture(e.pointerId)
      drag.current = { mode: 'move', base: hit, start: p }
      return
    }
    set({ sel: null })
    if (kind === 'text') {
      e.preventDefault()
      return edit({ at: p, text: '', size: TEXT_PX * scale(), color })
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { mode: 'draw' }
    draft.current = { id: ++serial, kind, color, width, points: [p] }
  }
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current
    if (!d) return
    const p = local(e)
    const live = draft.current
    if (d.mode === 'draw' && live) draft.current = { ...live, points: live.kind === 'pen' ? [...live.points, p] : [live.points[0], p] }
    if (d.mode === 'move') draft.current = { ...d.base, points: d.base.points.map(([x, y]): Pt => [x + p[0] - d.start[0], y + p[1] - d.start[1]]) }
    if (d.mode === 'resize') draft.current = resized(d.base, d.from, stretch(d.from, d.grip, p), d.grip, scale())
    paint()
  }
  const up = () => {
    const d = drag.current
    const live = draft.current
    drag.current = null
    draft.current = null
    const all = useAnnot.getState().shapes
    if (d?.mode === 'draw' && live && live.points.length > 1) push([...all, live])
    else if (d && d.mode !== 'draw' && live) push(all.map((s) => (s.id === live.id ? live : s)))
    else paint()
  }
  const place = () => {
    if (!note) return
    const text = note.text.trimEnd()
    const all = useAnnot.getState().shapes
    const old = all.find((s) => s.id === note.id)
    if (old && !text) push(all.filter((s) => s !== old))
    else if (old && text !== old.text) push(all.map((s) => (s === old ? { ...old, text } : s)))
    else if (!old && text.trim()) push([...all, { id: ++serial, kind: 'text', color: note.color, width, points: [note.at], text, size: note.size }])
    setNote(null)
  }
  const box = canvas.current?.getBoundingClientRect()
  return (
    <div className="cr-annot nodrag nopan nowheel">
      <canvas ref={canvas} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onMouseDown={(e) => { if (kind === 'text' || note) e.preventDefault() }} />
      {note && box && (
        <textarea
          ref={input}
          className="cr-annot-note"
          style={{
            left: `${(note.at[0] / UNIT) * 100}%`,
            top: `${(note.at[1] / UNIT) * (box.width / box.height) * 100}%`,
            color: note.color,
            fontSize: note.size * (box.width / UNIT),
            lineHeight: LEADING,
          }}
          rows={note.text.split('\n').length}
          value={note.text}
          placeholder={t('tb.annot.text')}
          onChange={(e) => setNote({ ...note, text: e.target.value })}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) place()
            if (e.key === 'Escape') setNote(null)
          }}
          onKeyUp={(e) => e.stopPropagation()}
          onBlur={() => { if (performance.now() - opened.current < 300) input.current?.focus(); else place() }}
        />
      )}
    </div>
  )
}

async function flatten(src: string): Promise<{ url: string; aspect: number }> {
  const img = await loadImage(src)
  const c = document.createElement('canvas')
  c.width = img.naturalWidth
  c.height = img.naturalHeight
  const g = c.getContext('2d')!
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, c.width, c.height)
  g.drawImage(img, 0, 0)
  drawShapes(g, useAnnot.getState().shapes, c.width / UNIT)
  return { url: await uploadCanvas(c, 'annotated.png'), aspect: c.width / c.height }
}

export function AnnotateBar({ node, src }: { node: ReelNode; src: string }) {
  const { shapes, past, future, kind, color, width, set } = useAnnot()
  const close = useTool((s) => s.close)
  const [busy, setBusy] = useState(false)
  useEffect(() => () => useAnnot.setState({ shapes: [], past: [], future: [], sel: null }), [])
  const save = async () => {
    setBusy(true)
    try {
      const { url, aspect } = await flatten(src)
      derive(node, 'image', { outputs: [url], aspect, name: t('tb.annot.title') }, false)
      close()
    } finally {
      setBusy(false)
    }
  }
  const drop = async () => {
    const picked = await pickScreenColor()
    if (picked) set({ color: picked })
  }
  return (
    <>
      <button className="cr-tb-btn" onClick={close}><IconClose size={16} /><span>{t('tb.annot.title')}</span></button>
      <Sep />
      {KINDS.map(([k, Icon]) => <IconBtn key={k} icon={<Icon />} title={t(`tb.annot.${k}`)} active={kind === k} onClick={() => set({ kind: k })} />)}
      <Sep />
      {COLORS.map((c) => <button key={c} className={`cr-annot-color${c === color ? ' is-active' : ''}`} style={{ background: c }} title={c} onClick={() => set({ color: c })} />)}
      {!COLORS.includes(color) && <button className="cr-annot-color is-active" style={{ background: color }} title={color} />}
      {canPickColor() && <IconBtn icon={<IconDropper />} title={t('tb.annot.pick')} onClick={() => void drop()} />}
      <input className="cr-tb-range" type="range" min={1} max={40} value={width} title={t('tb.annot.width')} onChange={(e) => set({ width: Number(e.target.value) })} />
      <Sep />
      <IconBtn icon={<IconUndo />} title={t('tb.undo')} disabled={!past.length} onClick={undoShape} />
      <IconBtn icon={<IconRedo />} title={t('tb.redo')} disabled={!future.length} onClick={redoShape} />
      <button className="cr-tb-save" disabled={busy || !shapes.length} onClick={() => void save()}>{t('tb.save')}</button>
    </>
  )
}
