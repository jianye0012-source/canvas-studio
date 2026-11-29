import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { create } from 'zustand'

import { derive } from '../../../canvas/derive'
import { t } from '../../../platform/i18n'
import { loadImage, uploadCanvas } from '../../../platform/media'
import type { ReelNode } from '../../../canvas/store'
import { IconArrow, IconClose, IconRedo, IconType, IconUndo } from '../../../ui/icons'
import { IconBox, IconPen } from '../../ui/icons'
import { IconBtn, Sep } from '../../ui/Bar'
import { useTool, useUndoKeys } from '../../mode'

type Kind = 'pen' | 'arrow' | 'box' | 'text'
type Pt = [number, number]
interface Shape { kind: Kind; color: string; width: number; points: Pt[]; text?: string }

const UNIT = 1000

interface AnnotState {
  shapes: Shape[]
  undone: Shape[]
  floor: number
  kind: Kind
  color: string
  width: number
  set: (part: Partial<Omit<AnnotState, 'set'>>) => void
}

const HISTORY = 30

const useAnnot = create<AnnotState>((set) => ({ shapes: [], undone: [], floor: 0, kind: 'pen', color: '#ff0000', width: 10, set }))

function undoShape() {
  const { shapes, undone, floor, set } = useAnnot.getState()
  if (shapes.length > floor) set({ shapes: shapes.slice(0, -1), undone: [...undone, shapes[shapes.length - 1]] })
}

function redoShape() {
  const { shapes, undone, set } = useAnnot.getState()
  if (undone.length) set({ shapes: [...shapes, undone[undone.length - 1]], undone: undone.slice(0, -1) })
}

const COLORS = ['#ffcc00', '#ff7a00', '#ff2d55', '#ff0000', '#8e5cff', '#3a86ff', '#ffffff']
const KINDS: [Kind, typeof IconPen][] = [['pen', IconPen], ['arrow', IconArrow], ['box', IconBox], ['text', IconType]]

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
      g.font = `600 ${s.width * 6 * k}px sans-serif`
      g.textBaseline = 'top'
      g.fillText(s.text ?? '', a[0] * k, a[1] * k)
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

export function AnnotateLayer() {
  const { shapes, kind, color, width, set } = useAnnot()
  const canvas = useRef<HTMLCanvasElement>(null)
  const live = useRef<Shape | null>(null)
  const [note, setNote] = useState<{ at: Pt; text: string } | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const opened = useRef(0)
  // the click that opens a note ends on the canvas node, which takes the focus: give it back to the note once the click settles
  useEffect(() => {
    if (!note) return
    const id = requestAnimationFrame(() => input.current?.focus())
    return () => cancelAnimationFrame(id)
  }, [!!note])

  const paint = () => {
    const c = canvas.current!
    c.width = Math.round(c.clientWidth * devicePixelRatio)
    c.height = Math.round(c.clientHeight * devicePixelRatio)
    const g = c.getContext('2d')!
    drawShapes(g, live.current ? [...useAnnot.getState().shapes, live.current] : useAnnot.getState().shapes, c.width / UNIT)
  }
  useEffect(paint, [shapes])
  useUndoKeys(undoShape, redoShape)

  const local = (e: PointerEvent): Pt => {
    const r = canvas.current!.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * UNIT, ((e.clientY - r.top) / r.width) * UNIT]
  }
  const commit = (s: Shape) => {
    const { shapes: all, floor } = useAnnot.getState()
    set({ shapes: [...all, s], undone: [], floor: Math.max(floor, all.length + 2 - HISTORY) })
  }
  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    e.stopPropagation()
    if (kind === 'text') {
      e.preventDefault()
      if (note) return place()
      opened.current = performance.now()
      return setNote({ at: local(e), text: '' })
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    live.current = { kind, color, width, points: [local(e)] }
  }
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const s = live.current
    if (!s) return
    s.points = s.kind === 'pen' ? [...s.points, local(e)] : [s.points[0], local(e)]
    paint()
  }
  const up = () => {
    const s = live.current
    live.current = null
    if (s && s.points.length > 1) commit(s)
    else paint()
  }
  const place = () => {
    if (!note) return
    if (note.text.trim()) commit({ kind: 'text', color, width, points: [note.at], text: note.text.trim() })
    setNote(null)
  }
  const box = canvas.current?.getBoundingClientRect()
  return (
    <div className="cr-annot nodrag nopan nowheel">
      <canvas ref={canvas} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onMouseDown={(e) => { if (kind === 'text') e.preventDefault() }} />
      {note && box && (
        <input
          ref={input}
          className="cr-annot-note"
          style={{ left: `${(note.at[0] / UNIT) * 100}%`, top: `${(note.at[1] / UNIT) * (box.width / box.height) * 100}%`, color, fontSize: width * 6 * (box.width / UNIT) }}
          value={note.text}
          placeholder={t('tb.annot.text')}
          onChange={(e) => setNote({ ...note, text: e.target.value })}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) place()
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
  const { shapes, undone, floor, kind, color, width, set } = useAnnot()
  const close = useTool((s) => s.close)
  const [busy, setBusy] = useState(false)
  useEffect(() => () => useAnnot.setState({ shapes: [], undone: [], floor: 0 }), [])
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
  return (
    <>
      <button className="cr-tb-btn" onClick={close}><IconClose size={16} /><span>{t('tb.annot.title')}</span></button>
      <Sep />
      {KINDS.map(([k, Icon]) => <IconBtn key={k} icon={<Icon />} title={t(`tb.annot.${k}`)} active={kind === k} onClick={() => set({ kind: k })} />)}
      <Sep />
      {COLORS.map((c) => <button key={c} className={`cr-annot-color${c === color ? ' is-active' : ''}`} style={{ background: c }} title={c} onClick={() => set({ color: c })} />)}
      <input className="cr-tb-range" type="range" min={2} max={20} value={width} title={t('tb.annot.width')} onChange={(e) => set({ width: Number(e.target.value) })} />
      <Sep />
      <IconBtn icon={<IconUndo />} title={t('tb.undo')} disabled={shapes.length <= floor} onClick={undoShape} />
      <IconBtn icon={<IconRedo />} title={t('tb.redo')} disabled={!undone.length} onClick={redoShape} />
      <button className="cr-tb-save" disabled={busy || !shapes.length} onClick={() => void save()}>{t('tb.save')}</button>
    </>
  )
}
