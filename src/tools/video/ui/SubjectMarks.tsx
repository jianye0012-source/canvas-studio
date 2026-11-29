import { useRef, useState, type PointerEvent } from 'react'
import { create } from 'zustand'

import { t } from '../../../platform/i18n'
import { shortId } from '../../../platform/id'
import type { Box } from '../videoOps'
import '../../../styles/video-tools.css'

export type Pt = [number, number]
export type SubjectTool = 'point' | 'box' | 'brush' | 'eraser'
export interface Stroke { pts: Pt[]; width: number; erase?: boolean }
/** The area a mark selects on the first frame, shown before the edit runs: `scope` is the box of the object clicked, `noun` the part named in its instruction. */
export interface MarkPreview { state: 'busy' | 'ready' | 'failed'; overlay?: string; scope?: Box; noun?: string; look?: string; nounFrom?: string; whole?: 'noAgent' | 'notFound' }
export interface SubjectMark { id: string; points: Pt[]; box?: Box; strokes: Stroke[]; text: string; image: string; preview?: MarkPreview }

interface SubjectState {
  marks: SubjectMark[]
  active: number
  tool: SubjectTool
  size: number
  notice: string
  /** The instruction a new mark starts with (handed over from a video node's prompt). */
  seed: string
  set: (part: Partial<Omit<SubjectState, 'set'>>) => void
}

export const MAX_MARKS = 5
const MIN_BOX = 0.02

export const useSubject = create<SubjectState>((set) => ({ marks: [], active: -1, tool: 'point', size: 0.03, notice: '', seed: '', set }))

export const resetSubject = () => useSubject.setState({ marks: [], active: -1, notice: '', seed: '' })

const blankMark = (part: Partial<SubjectMark>): SubjectMark => ({ id: shortId(), points: [], strokes: [], text: useSubject.getState().seed, image: '', ...part })

/** Changes the mark with this id, wherever it is in the list now. */
export function patchMark(id: string, fn: (m: SubjectMark) => SubjectMark) {
  const { marks, set } = useSubject.getState()
  if (marks.some((m) => m.id === id)) set({ marks: marks.map((m) => (m.id === id ? fn(m) : m)) })
}

function anchorOf(m: SubjectMark): Pt {
  if (m.box) return [m.box[0], m.box[1]]
  return m.points[0] ?? m.strokes[0].pts[0]
}

function add(part: Partial<SubjectMark>) {
  const { marks, set } = useSubject.getState()
  if (marks.length >= MAX_MARKS) return set({ notice: t('sm.limit', MAX_MARKS) })
  set({ marks: [...marks, blankMark(part)], active: marks.length, notice: '' })
}

function patchActive(fn: (m: SubjectMark) => SubjectMark) {
  const { marks, active, set } = useSubject.getState()
  set({ marks: marks.map((m, i) => (i === active ? fn(m) : m)) })
}

const path = (pts: Pt[]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ') + (pts.length === 1 ? ` L${pts[0][0] + 0.0001} ${pts[0][1]}` : '')

export function SubjectLayer() {
  const { marks, active, tool, size, notice, set } = useSubject()
  const root = useRef<HTMLDivElement>(null)
  const start = useRef<Pt | null>(null)
  const live = useRef<Stroke | null>(null)
  const [drag, setDrag] = useState<Box | null>(null)
  const [, redraw] = useState(0)
  const local = (e: PointerEvent): Pt => {
    const r = root.current!.getBoundingClientRect()
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]
  }
  const span = (a: Pt, b: Pt): Box => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])]
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.stopPropagation()
    if (tool === 'point') return add({ points: [local(e)] })
    const brushy = marks[active]?.strokes.length > 0
    if (tool === 'eraser' && !brushy) return set({ notice: t('sm.eraseHint') })
    if (tool === 'brush' && !brushy && marks.length >= MAX_MARKS) return set({ notice: t('sm.limit', MAX_MARKS) })
    e.currentTarget.setPointerCapture(e.pointerId)
    if (tool === 'box') {
      start.current = local(e)
      return setDrag(span(start.current, start.current))
    }
    live.current = { pts: [local(e)], width: size, erase: tool === 'eraser' }
    redraw((n) => n + 1)
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (start.current) return setDrag(span(start.current, local(e)))
    if (!live.current) return
    live.current.pts.push(local(e))
    redraw((n) => n + 1)
  }
  const up = () => {
    const stroke = live.current
    live.current = null
    if (stroke) {
      if (marks[active]?.strokes.length) patchActive((m) => ({ ...m, strokes: [...m.strokes, stroke] }))
      else add({ strokes: [stroke] })
    }
    const box = drag
    start.current = null
    setDrag(null)
    if (!box) return
    if (box[2] < MIN_BOX || box[3] < MIN_BOX) return set({ notice: t('sm.tooSmall') })
    add({ box })
  }
  const px = root.current?.offsetWidth ?? 1
  const strokes = (list: Stroke[]) => list.map((s, i) => <path key={i} d={path(s.pts)} stroke={s.erase ? '#000' : '#fff'} strokeWidth={s.width * px} vectorEffect="non-scaling-stroke" />)
  const pct = (v: number) => `${v * 100}%`
  return (
    <div ref={root} className={`cr-mark cr-sm nodrag nopan nowheel is-${tool}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {marks.map((m, i) => m.preview?.overlay && <img key={`o${m.id}`} className={`cr-sm-overlay${i === active ? ' is-active' : ''}`} src={m.preview.overlay} alt="" draggable={false} />)}
      {marks.map((m) => m.preview?.state === 'busy' && m.points[0] && <span key={`w${m.id}`} className="cr-sm-busy" style={{ left: pct(m.points[0][0]), top: pct(m.points[0][1]) }} />)}
      <svg viewBox="0 0 1 1" preserveAspectRatio="none">
        <defs>
          {marks.map((m, i) => m.strokes.length > 0 && (
            <mask key={i} id={`cr-sm-${i}`} maskUnits="userSpaceOnUse" x="0" y="0" width="1" height="1">
              <g fill="none" strokeLinecap="round" strokeLinejoin="round">{strokes(i === active && live.current ? [...m.strokes, live.current] : m.strokes)}</g>
            </mask>
          ))}
        </defs>
        {marks.map((m, i) => m.strokes.length > 0 && <rect key={i} className={i === active ? 'is-active' : ''} width="1" height="1" mask={`url(#cr-sm-${i})`} />)}
        {live.current && !marks[active]?.strokes.length && <g className="cr-sm-live" fill="none" strokeLinecap="round" strokeLinejoin="round">{strokes([live.current])}</g>}
      </svg>
      {marks.map((m, i) => m.box && (
        <span
          key={`b${i}`}
          className={`cr-mark-box${i === active ? ' is-active' : ''}`}
          style={{ left: pct(m.box[0]), top: pct(m.box[1]), width: pct(m.box[2]), height: pct(m.box[3]) }}
        />
      ))}
      {drag && <span className="cr-mark-box" style={{ left: pct(drag[0]), top: pct(drag[1]), width: pct(drag[2]), height: pct(drag[3]) }} />}
      {marks.map((m, i) => m.points.map(([x, y], j) => <span key={`p${i}-${j}`} className="cr-mark-dot" style={{ left: pct(x), top: pct(y) }} />))}
      {marks.map((m, i) => {
        const [x, y] = anchorOf(m)
        return (
          <button
            key={`n${i}`}
            className={`cr-sm-badge${i === active ? ' is-active' : ''}`}
            style={{ left: pct(x), top: pct(y) }}
            title={t('sm.jump')}
            onPointerDown={(e) => { e.stopPropagation(); set({ active: i }) }}
          >
            {i + 1}
          </button>
        )
      })}
      {notice && <div className="cr-sm-notice">{notice}</div>}
    </div>
  )
}
