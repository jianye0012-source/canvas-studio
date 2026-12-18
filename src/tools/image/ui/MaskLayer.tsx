import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'

import { t } from '../../../platform/i18n'
import { loadImage } from '../../../platform/media'
import { cutout } from '../moveObject'
import { IconTrash } from '../../../ui/icons'
import {
  addDraft,
  blank,
  brushDraft,
  draftReady,
  drawStrokes,
  dropDraft,
  MIN_BOX,
  rasterize,
  recognize,
  redo,
  shifted,
  startMask,
  undo,
  useMask,
  type Box,
  type Draft,
  type Pt,
  type Shift,
  type Stroke,
} from './maskEdit'
import { Thumb } from './MaskBar'
import { RefButton, RefThumb } from './MaskRef'
import { useUndoKeys, type MaskTool } from '../../mode'
import '../../../styles/image-tools.css'

const MAX_EDITS = 10

function checker(k: number): CanvasPattern {
  const s = Math.max(1, Math.round(12 * k))
  const c = blank(s * 2, s * 2)
  const g = c.getContext('2d')!
  g.fillStyle = '#d5d5d5'
  g.fillRect(0, 0, s * 2, s * 2)
  g.fillStyle = '#f2f2f2'
  g.fillRect(0, 0, s, s)
  g.fillRect(s, s, s, s)
  return g.createPattern(c, 'repeat')!
}

function Frame({ box, w, h, faint, children }: { box: Box; w: number; h: number; faint?: boolean; children?: ReactNode }) {
  const style = { left: `${(box.x / w) * 100}%`, top: `${(box.y / h) * 100}%`, width: `${(box.width / w) * 100}%`, height: `${(box.height / h) * 100}%` }
  return <div className={`cr-me-frame${faint ? ' is-faint' : ''}`} style={style}>{children}</div>
}

function DraftCard({ draft }: { draft: Draft }) {
  const { src, w, h, set } = useMask()
  const style = { left: `calc(${((draft.box.x + draft.box.width) / w) * 100}% + 8px)`, top: `${(draft.box.y / h) * 100}%` }
  const stop = (e: PointerEvent) => e.stopPropagation()
  if (draft.state === 'busy') return <div className="cr-me-card" style={style} onPointerDown={stop}><span className="cr-spinner cr-spinner-sm" />{t('me.recognizing')}</div>
  if (draft.state === 'failed') {
    return (
      <div className="cr-me-card is-column" style={style} onPointerDown={stop}>
        <span className="cr-me-muted">{t('me.notFound')}</span>
        <button className="cr-me-ghost" onClick={dropDraft}>{t('me.cancel')}</button>
      </div>
    )
  }
  const tag = <span className="cr-me-tag"><Thumb src={src} box={draft.box} w={w} h={h} />{draft.name ?? t('me.selection')}</span>
  if (!draft.action) {
    return (
      <div className="cr-me-card" style={style} onPointerDown={stop}>
        {tag}
        <button className="cr-me-pick" onClick={() => set({ draft: { ...draft, action: 'modify' } })}>{t('me.modify')}</button>
        {!draft.strokes.length && <button className="cr-me-pick" onClick={() => set({ draft: { ...draft, action: 'move', move: { dx: 0, dy: 0, scale: 1 } } })}>{t('me.move')}</button>}
      </div>
    )
  }
  const error = draft.error && <span className="cr-me-error">{t(draft.error === 'target' ? 'p2.me.targetRequired' : 'p2.me.promptRequired')}</span>
  if (draft.action === 'move') {
    const to = shifted(draft.box, draft.move!)
    return (
      <div className="cr-me-card is-column is-prompt" style={{ left: `calc(${((to.x + to.width) / w) * 100}% + 8px)`, top: `${(to.y / h) * 100}%` }} onPointerDown={stop}>
        {tag}
        {!draftReady(draft) && <span className="cr-me-muted">{t('me.moveTarget')}</span>}
        <input
          autoFocus
          className="cr-me-line"
          placeholder={t('p2.me.movePrompt')}
          value={draft.prompt}
          onChange={(e) => set({ draft: { ...draft, prompt: e.target.value, error: undefined } })}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) addDraft() }}
        />
        {error}
        <footer>
          <span />
          <span>
            <button className="cr-me-round" title={t('me.delete')} onClick={dropDraft}><IconTrash /></button>
            <button className="cr-me-add" onClick={addDraft}>{t('me.add')}</button>
          </span>
        </footer>
      </div>
    )
  }
  return (
    <div className="cr-me-card is-column is-prompt" style={style} onPointerDown={stop}>
      {draft.ref && <RefThumb draft={draft} url={draft.ref.url} />}
      {tag}
      <textarea
        autoFocus
        rows={3}
        placeholder={t('me.describe')}
        value={draft.prompt}
        onChange={(e) => set({ draft: { ...draft, prompt: e.target.value, error: undefined } })}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); addDraft() } }}
      />
      {error}
      <footer>
        <RefButton draft={draft} />
        <span>
          <button className="cr-me-round" title={t('me.delete')} onClick={dropDraft}><IconTrash /></button>
          <button className="cr-me-add" onClick={addDraft}>{t('me.add')}</button>
        </span>
      </footer>
    </div>
  )
}

export function MaskLayer({ src, tool, from }: { src: string; tool: MaskTool; from?: Stroke[] }) {
  const { w, h, pen, strokes, draft, regions, notice, set } = useMask()
  const root = useRef<HTMLDivElement>(null)
  const view = useRef<HTMLCanvasElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const work = useRef<HTMLCanvasElement | null>(null)
  const live = useRef<Stroke | null>(null)
  const start = useRef<Pt | null>(null)
  const [drag, setDrag] = useState<Box | null>(null)
  const shift = useRef<{ from: Pt; base: Shift; resize?: Pt } | null>(null)
  const photo = useRef<HTMLImageElement | null>(null)
  const ghost = useRef<{ mask: HTMLCanvasElement; cut: HTMLCanvasElement } | null>(null)

  useEffect(() => {
    startMask(src, tool === 'element' ? 'point' : 'brush', from)
    photo.current = null
    void loadImage(src).then((img) => { photo.current = img })
    return () => startMask('', 'brush')
  }, [src, tool])
  useUndoKeys(() => undo(tool), () => redo(tool))

  const paint = () => {
    const c = view.current
    const m = work.current
    if (!c || !m) return
    const s = useMask.getState()
    const g = c.getContext('2d')!
    g.clearRect(0, 0, c.width, c.height)
    if (tool === 'element') {
      g.globalAlpha = 0.4
      s.regions.forEach((r) => g.drawImage(r.mask, 0, 0))
      g.globalAlpha = 0.55
      if (s.draft?.mask) g.drawImage(s.draft.mask, 0, 0)
      g.globalAlpha = 0.7
      g.drawImage(m, 0, 0)
      g.globalAlpha = 1
      const mask = s.draft?.mask ?? m
      if (s.draft?.move && photo.current) {
        if (ghost.current?.mask !== mask) ghost.current = { mask, cut: cutout(photo.current, mask) }
        const { box } = s.draft
        const to = shifted(box, s.draft.move)
        g.drawImage(ghost.current.cut, box.x, box.y, box.width, box.height, to.x, to.y, to.width, to.height)
      }
      return
    }
    const tint = blank(c.width, c.height)
    const tg = tint.getContext('2d')!
    tg.drawImage(m, 0, 0)
    tg.globalCompositeOperation = 'source-in'
    tg.fillStyle = checker(c.width / root.current!.offsetWidth)
    tg.fillRect(0, 0, c.width, c.height)
    g.globalAlpha = 0.85
    g.drawImage(tint, 0, 0)
    g.globalAlpha = 1
  }

  useEffect(() => {
    if (w) set({ unit: w / root.current!.offsetWidth })
  }, [w, set])

  useEffect(() => {
    if (!w) return
    work.current = rasterize(w, h, tool === 'element' ? draft?.strokes ?? [] : strokes)
    paint()
  }, [w, h, tool, strokes, draft?.strokes, draft?.mask, draft?.move, regions])

  const rect = () => root.current!.getBoundingClientRect()
  const at = (e: PointerEvent): Pt => {
    const r = rect()
    return [Math.min(w, Math.max(0, ((e.clientX - r.left) / r.width) * w)), Math.min(h, Math.max(0, ((e.clientY - r.top) / r.height) * h))]
  }
  const boxOf = (a: Pt, b: Pt): Box => ({ x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), width: Math.abs(b[0] - a[0]), height: Math.abs(b[1] - a[1]) })
  const segment = (s: Stroke) => {
    drawStrokes(work.current!.getContext('2d')!, [s])
    paint()
  }

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !w) return
    e.stopPropagation()
    const s = useMask.getState()
    const p = at(e)
    if (tool === 'element' && s.draft?.move && s.draft.state === 'ready') {
      e.currentTarget.setPointerCapture(e.pointerId)
      shift.current = { from: p, base: s.draft.move }
      return
    }
    if (tool === 'element' && s.draft && !(s.pen === 'brush' && s.draft.strokes.length)) return set({ notice: t('me.finishFirst') })
    if (tool === 'element' && !s.draft && s.regions.length >= MAX_EDITS) return set({ notice: t('me.maxCount', MAX_EDITS) })
    if (tool === 'element' && s.pen === 'point') return void recognize({ point: p })
    e.currentTarget.setPointerCapture(e.pointerId)
    set({ notice: '' })
    if (s.pen === 'box') {
      start.current = p
      return setDrag(boxOf(p, p))
    }
    live.current = { pts: [p], width: (s.size * w) / rect().width, erase: s.pen === 'eraser' }
    segment(live.current)
  }

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const r = rect()
    const k = r.width / root.current!.offsetWidth
    if (ring.current) {
      const d = useMask.getState().size / k
      Object.assign(ring.current.style, { display: 'block', width: `${d}px`, height: `${d}px`, left: `${(e.clientX - r.left) / k}px`, top: `${(e.clientY - r.top) / k}px` })
    }
    if (start.current) return setDrag(boxOf(start.current, at(e)))
    const d = useMask.getState().draft
    if (shift.current && d) {
      const [px, py] = at(e)
      const { from, base, resize } = shift.current
      if (resize) {
        const scale = Math.max(0.1, (base.scale * Math.hypot(px - resize[0], py - resize[1])) / Math.max(1, Math.hypot(from[0] - resize[0], from[1] - resize[1])))
        return set({ draft: { ...d, move: { ...base, scale }, error: undefined } })
      }
      return set({ draft: { ...d, move: { ...base, dx: Math.round(base.dx + px - from[0]), dy: Math.round(base.dy + py - from[1]) }, error: undefined } })
    }
    const s = live.current
    if (!s) return
    const p = at(e)
    segment({ ...s, pts: [s.pts[s.pts.length - 1], p] })
    s.pts.push(p)
  }

  const up = () => {
    shift.current = null
    const s = live.current
    live.current = null
    if (s) {
      if (tool === 'element') brushDraft(s)
      else set({ strokes: [...useMask.getState().strokes, s], undone: [] })
    }
    const a = start.current
    start.current = null
    if (!a || !drag) return
    setDrag(null)
    const k = w / rect().width
    if (drag.width < MIN_BOX * k || drag.height < MIN_BOX * k) return set({ notice: t('me.boxTooSmall') })
    if (tool === 'element') return void recognize({ box: drag })
    set({ strokes: [...useMask.getState().strokes, { pts: [[drag.x, drag.y], [drag.x + drag.width, drag.y + drag.height]], width: 0, rect: true }], undone: [] })
  }

  const resize = (e: PointerEvent<HTMLSpanElement>) => {
    const d = useMask.getState().draft
    if (e.button !== 0 || !d?.move) return
    e.stopPropagation()
    root.current!.setPointerCapture(e.pointerId)
    const to = shifted(d.box, d.move)
    shift.current = { from: at(e), base: d.move, resize: [to.x + to.width / 2, to.y + to.height / 2] }
  }

  const idle = tool === 'element' && !regions.length && !draft && !drag
  const brushy = pen === 'brush' || pen === 'eraser'
  return (
    <div
      ref={root}
      className={`cr-me nodrag nopan nowheel is-${pen}`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerLeave={() => { if (ring.current) ring.current.style.display = 'none' }}
    >
      {w > 0 && <canvas ref={view} width={w} height={h} />}
      {idle && <div className="cr-me-dim"><span>{t(`me.hint.${pen}`)}</span></div>}
      {tool === 'element' && regions.map((r, i) => <Frame key={i} box={r.box} w={w} h={h} faint />)}
      {draft && draft.state === 'busy' && !draft.box.width && <span className="cr-me-point" style={{ left: `${(draft.box.x / w) * 100}%`, top: `${(draft.box.y / h) * 100}%` }} />}
      {draft && draft.box.width > 0 && <Frame box={draft.box} w={w} h={h} faint={!!draft.move} />}
      {draft?.move && draft.state === 'ready' && (
        <Frame box={shifted(draft.box, draft.move)} w={w} h={h}>
          {['tl', 'tr', 'bl', 'br'].map((c) => <span key={c} className={`cr-me-corner is-${c}`} onPointerDown={resize} />)}
        </Frame>
      )}
      {drag && <Frame box={drag} w={w} h={h} />}
      {draft && <DraftCard draft={draft} />}
      {notice && <div className="cr-me-notice">{notice}</div>}
      {brushy && <div ref={ring} className={`cr-me-ring${pen === 'eraser' ? ' is-eraser' : ''}`} />}
    </div>
  )
}
