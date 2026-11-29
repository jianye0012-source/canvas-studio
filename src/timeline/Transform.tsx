import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'

import { t } from '../platform/i18n'
import { useEdit } from './editStore'
import { outputSize } from './export'
import { baseRect, clampScale, hits, matrix, matrixOf, placedRect, visibleVideos } from './layout'
import { covers, type Rect, type TextItem, type Timeline } from './model'
import { activeTexts, shownTexts, textBox } from './text'

type Handle = 'tl' | 'tr' | 'br' | 'bl'
type Guides = { x: number[]; y: number[] }

interface Drag {
  id: string
  text: boolean
  handle: Handle | null
  x: number
  y: number
  unit: number
  base: Timeline
  start: Rect
  origin: Rect
  scale: number
  moved: boolean
}

const HANDLES: Handle[] = ['tl', 'tr', 'br', 'bl']
const SNAP_PX = 6
const textScale = (s: number) => Math.max(0.1, Math.min(4, s))
const tenth = (v: number) => Math.round(v * 10) / 10

function nearest(values: number[], targets: number[], limit: number) {
  let best: { delta: number; guide: number } | null = null
  for (const v of values) for (const g of targets) if (Math.abs(g - v) <= limit && (!best || Math.abs(g - v) < Math.abs(best.delta))) best = { delta: g - v, guide: g }
  return best
}

function guidesFor(tl: Timeline, id: string, time: number, ow: number, oh: number): Guides {
  const out = { x: [0, ow / 2, ow], y: [0, oh / 2, oh] }
  for (const c of visibleVideos(tl, time)) {
    if (c.id === id) continue
    const r = placedRect(c, ow, oh, covers(tl))
    out.x.push(r.left, r.left + r.width / 2, r.left + r.width)
    out.y.push(r.top, r.top + r.height / 2, r.top + r.height)
  }
  return out
}

function moveTo(d: Drag, dx: number, dy: number, g: Guides, limit: number): [Rect, Guides | null] {
  const r = { ...d.start, left: d.start.left + dx, top: d.start.top + dy }
  const sx = nearest([r.left, r.left + r.width / 2, r.left + r.width], g.x, limit)
  const sy = nearest([r.top, r.top + r.height / 2, r.top + r.height], g.y, limit)
  return [{ ...r, left: r.left + (sx?.delta ?? 0), top: r.top + (sy?.delta ?? 0) }, sx || sy ? { x: sx ? [sx.guide] : [], y: sy ? [sy.guide] : [] } : null]
}

function scaleTo(d: Drag, dx: number, dy: number, g: Guides, limit: number, clamp: (s: number) => number): [Rect, number, Guides | null] {
  const h = d.handle!
  const left = h === 'tl' || h === 'bl'
  const up = h === 'tl' || h === 'tr'
  const fx = left ? d.start.left + d.start.width : d.start.left
  const fy = up ? d.start.top + d.start.height : d.start.top
  const px = (left ? d.start.left : d.start.left + d.start.width) + dx
  const py = (up ? d.start.top : d.start.top + d.start.height) + dy
  let scale = clamp(Math.max((left ? fx - px : px - fx) / d.origin.width, (up ? fy - py : py - fy) / d.origin.height))
  let guides: Guides | null = null
  let best = limit
  const sign = (a: boolean) => (a ? -1 : 1)
  const tries = [
    ...g.x.flatMap((v) => [1, 2].map((m) => ({ axis: 'x', v, s: (m * sign(left) * (v - fx)) / d.origin.width, size: d.origin.width }))),
    ...g.y.flatMap((v) => [1, 2].map((m) => ({ axis: 'y', v, s: (m * sign(up) * (v - fy)) / d.origin.height, size: d.origin.height }))),
  ]
  for (const c of tries) {
    if (clamp(c.s) !== c.s) continue
    const dist = Math.abs(c.s - scale) * c.size
    if (dist <= best) { best = dist; guides = { x: c.axis === 'x' ? [c.v] : [], y: c.axis === 'y' ? [c.v] : [] }; scale = c.s }
  }
  const w = d.origin.width * scale
  const hgt = d.origin.height * scale
  return [{ left: left ? fx - w : fx, top: up ? fy - hgt : fy, width: w, height: hgt }, scale, guides]
}

export function Transform() {
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [guides, setGuides] = useState<Guides | null>(null)
  const { tl, time, selected, selectedText, live, commit, select, selectText, setPlaying } = useEdit()
  const probe = useRef<CanvasRenderingContext2D | null>(null)
  const [ow, oh] = outputSize(tl, 1080)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  const k = Math.min(size.w / ow, size.h / oh) || 1
  const cl = (size.w - ow * k) / 2
  const ct = (size.h - oh * k) / 2
  const visible = visibleVideos(tl, time)
  const texts = activeTexts(shownTexts(tl), time)
  const clip = visible.find((c) => c.id === selected[0])
  const text = texts.find((x) => x.id === selectedText)
  const measure = (item: TextItem) => {
    probe.current ??= new OffscreenCanvas(1, 1).getContext('2d') as unknown as CanvasRenderingContext2D
    const { box } = textBox(probe.current, item, ow, oh)
    const z = (item.style.scale ?? 100) / 100
    const [w, h] = [box.width / z, box.height / z]
    return { box, origin: { left: box.left + (box.width - w) / 2, top: box.top + (box.height - h) / 2, width: w, height: h }, scale: z }
  }

  const toOutput = (e: ReactPointerEvent) => {
    const el = ref.current!
    const r = el.getBoundingClientRect()
    const zoom = r.width / el.clientWidth
    return { x: ((e.clientX - r.left) / zoom - cl) / k, y: ((e.clientY - r.top) / zoom - ct) / k, unit: zoom * k }
  }

  const begin = (e: ReactPointerEvent, id: string, handle: Handle | null) => {
    const item = texts.find((x) => x.id === id)
    const c = tl.clips.find((x) => x.id === id)
    const p = toOutput(e)
    const geo = item ? measure(item) : { box: placedRect(c!, ow, oh, covers(tl)), origin: baseRect(c!, ow, oh, covers(tl)), scale: matrixOf(c!)[0][0] }
    setPlaying(false)
    drag.current = { id, text: !!item, handle, x: e.clientX, y: e.clientY, unit: p.unit, base: tl, start: geo.box, origin: geo.origin, scale: geo.scale, moved: false }
    ref.current!.setPointerCapture(e.pointerId)
  }

  const down = (e: ReactPointerEvent) => {
    if (e.button !== 0) return
    e.stopPropagation()
    const p = toOutput(e)
    const word = texts.filter((x) => { const { box: b } = measure(x); return p.x >= b.left && p.x <= b.left + b.width && p.y >= b.top && p.y <= b.top + b.height }).pop()
    if (word) {
      selectText(word.id)
      useEdit.setState({ panel: tl.subtitles.includes(word) ? 'subtitle' : 'text' })
      return begin(e, word.id, null)
    }
    const hit = visible.filter((c) => hits(c, ow, oh, p.x, p.y, covers(tl))).pop()
    if (!hit) return select([])
    select([hit.id])
    useEdit.setState({ panel: 'clip' })
    begin(e, hit.id, null)
  }

  const result = (e: ReactPointerEvent): Timeline | null => {
    const d = drag.current
    if (!d) return null
    const dx = (e.clientX - d.x) / d.unit
    const dy = (e.clientY - d.y) / d.unit
    const g = guidesFor(d.base, d.id, time, ow, oh)
    const limit = SNAP_PX / d.unit
    let rect: Rect
    let lines: Guides | null
    let scale = d.scale
    if (d.handle) [rect, scale, lines] = scaleTo(d, dx, dy, g, limit, d.text ? textScale : clampScale)
    else [rect, lines] = moveTo(d, dx, dy, g, limit)
    setGuides(lines)
    if (d.text) {
      const style = {
        x: tenth(((rect.left + rect.width / 2) / ow) * 100),
        y: tenth(((rect.top + rect.height / 2) / oh) * 100),
        ...(d.handle ? { scale: Math.round(scale * 100) } : {}),
      }
      const place = (x: TextItem): TextItem => (x.id === d.id ? { ...x, style: { ...x.style, ...style } } : x)
      return { ...d.base, texts: d.base.texts.map(place), subtitles: d.base.subtitles.map(place) }
    }
    const transform = matrix(scale, rect.left - d.origin.left * scale, rect.top - d.origin.top * scale)
    return { ...d.base, clips: d.base.clips.map((c) => (c.id === d.id ? { ...c, transform } : c)) }
  }

  const move = (e: ReactPointerEvent) => {
    const d = drag.current
    if (!d) return
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 3) return
    d.moved = true
    const next = result(e)
    if (next) live(next)
  }

  const up = (e: ReactPointerEvent) => {
    const d = drag.current
    if (!d?.moved) { drag.current = null; return }
    const next = result(e)
    drag.current = null
    setGuides(null)
    useEdit.setState({ tl: d.base })
    if (next) commit(next)
  }

  const target = text ? { id: text.id, box: measure(text).box } : clip && { id: clip.id, box: placedRect(clip, ow, oh, covers(tl)) }
  const circle = !text && clip?.maskShape === 'circle'
  return (
    <div ref={ref} className="cr-tl-transform nodrag" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {guides?.x.map((x) => <i key={`x${x}`} className="cr-tl-guide is-x" style={{ left: cl + x * k, top: ct, height: oh * k }} />)}
      {guides?.y.map((y) => <i key={`y${y}`} className="cr-tl-guide is-y" style={{ top: ct + y * k, left: cl, width: ow * k }} />)}
      {target && (
        <div
          className={`cr-tl-tbox${circle ? ' is-circle' : ''}`}
          style={{ left: cl + target.box.left * k, top: ct + target.box.top * k, width: target.box.width * k, height: target.box.height * k }}
          onPointerDown={(e) => { if (e.button === 0) { e.stopPropagation(); begin(e, target.id, null) } }}
        >
          {HANDLES.map((h) => (
            <button key={h} className={`cr-tl-thandle is-${h}`} aria-label={t('edit.adjustSize')} onPointerDown={(e) => { if (e.button === 0) { e.stopPropagation(); begin(e, target.id, h) } }} />
          ))}
        </div>
      )}
    </div>
  )
}
