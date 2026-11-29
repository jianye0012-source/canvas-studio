import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'

import { loadFonts } from '../../fonts/library'
import { t } from '../../platform/i18n'
import { uuid } from '../../platform/id'
import { newText, paint } from '../text'
import { useOpening, type Overlay } from '../store'
import type { Rect, TextItem } from '../../timeline/model'
import { fontOf, textBox } from '../../timeline/text'
import { useUndoKeys } from '../../tools/mode'
import { TextToolbar } from './TextToolbar'

const SNAP = 1.2

type Drag = { kind: 'move'; id: string; x: number; y: number; sx: number; sy: number } | { kind: 'size'; id: string; x: number; size: number; width: number; dir: number }

let clipboard: TextItem | null = null

const patchText = (id: string, fn: (x: TextItem) => TextItem) => useOpening.setState((s) => ({ texts: s.texts.map((x) => (x.id === id ? fn(x) : x)) }))

function useHistory() {
  const texts = useOpening((s) => s.texts)
  const overlay = useOpening((s) => s.overlay)
  const stack = useRef<{ texts: TextItem[]; overlay: Overlay | null }[]>([])
  const at = useRef(-1)
  const applying = useRef(false)
  useEffect(() => {
    if (applying.current) { applying.current = false; return }
    const timer = window.setTimeout(() => {
      const snap = { texts, overlay }
      if (JSON.stringify(stack.current[at.current]) === JSON.stringify(snap)) return
      stack.current = [...stack.current.slice(0, at.current + 1), snap].slice(-50)
      at.current = stack.current.length - 1
    }, 400)
    return () => window.clearTimeout(timer)
  }, [texts, overlay])
  const go = useCallback((step: number) => {
    const next = stack.current[at.current + step]
    if (!next) return
    at.current += step
    applying.current = true
    useOpening.setState((s) => ({ ...next, activeText: next.texts.some((x) => x.id === s.activeText) ? s.activeText : null }))
  }, [])
  useUndoKeys(useCallback(() => go(-1), [go]), useCallback(() => go(1), [go]))
}

export function TextLayers() {
  const texts = useOpening((s) => s.texts)
  const overlay = useOpening((s) => s.overlay)
  const active = useOpening((s) => s.activeText)
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const drag = useRef<Drag | null>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [editing, setEditing] = useState<string | null>(null)
  const [guides, setGuides] = useState<{ v: boolean; h: boolean }>({ v: false, h: false })
  const [boxes, setBoxes] = useState<Record<string, Rect>>({})
  useHistory()

  useLayoutEffect(() => {
    const el = root.current!
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    if (size.w && !useOpening.getState().texts.length) {
      const item = newText(50, 50)
      useOpening.setState({ texts: [item], activeText: item.id })
      setEditing(item.id)
    }
  }, [size.w > 0])

  useEffect(() => {
    const c = canvas.current
    if (!c || !size.w) return
    let live = true
    const draw = () => {
      if (!live) return
      const dpr = devicePixelRatio || 1
      c.width = Math.round(size.w * dpr)
      c.height = Math.round(size.h * dpr)
      const ctx = c.getContext('2d')!
      ctx.scale(dpr, dpr)
      paint(ctx, texts, null, size.w, size.h, editing ?? undefined)
      setBoxes(Object.fromEntries(texts.map((x) => [x.id, textBox(ctx, x, size.w, size.h).box])))
    }
    draw()
    void loadFonts(texts.map((x) => x.style.fontFamily)).then(draw)
    return () => { live = false }
  }, [texts, size, editing])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement
      const s = useOpening.getState()
      if (e.key === 'Escape' && (editing || s.activeText)) {
        e.stopImmediatePropagation()
        if (editing) setEditing(null)
        else useOpening.setState({ activeText: null })
        return
      }
      if (typing || !s.activeText) return
      const item = s.texts.find((x) => x.id === s.activeText)
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'c' && item) { e.preventDefault(); clipboard = item; return }
      if (mod && e.key.toLowerCase() === 'v' && clipboard) {
        e.preventDefault()
        const copy = { ...clipboard, id: uuid(), style: { ...clipboard.style, x: Math.min(95, clipboard.style.x + 3), y: Math.min(95, clipboard.style.y + 3) } }
        clipboard = copy
        useOpening.setState({ texts: [...s.texts, copy], activeText: copy.id })
        return
      }
      if (!mod && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault()
        useOpening.setState({ texts: s.texts.filter((x) => x.id !== s.activeText), activeText: null })
      }
    }
    document.addEventListener('keydown', key, true)
    return () => document.removeEventListener('keydown', key, true)
  }, [editing])

  const pct = (e: { clientX: number; clientY: number }) => {
    const r = root.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 }
  }
  const empty = (e: ReactPointerEvent) => {
    if (e.target !== e.currentTarget && e.target !== canvas.current) return
    if (editing) return setEditing(null)
    if (active) return useOpening.setState({ activeText: null })
    const { x, y } = pct(e)
    const item = newText(x, y)
    useOpening.setState((s) => ({ texts: [...s.texts, item], activeText: item.id }))
    setEditing(item.id)
  }
  const start = (e: ReactPointerEvent, d: Drag) => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    useOpening.setState({ activeText: d.id })
    drag.current = d
  }
  const move = (e: ReactPointerEvent) => {
    const d = drag.current
    if (!d) return
    const p = pct(e)
    if (d.kind === 'move') {
      let x = d.sx + p.x - d.x
      let y = d.sy + p.y - d.y
      const v = Math.abs(x - 50) < SNAP
      const h = Math.abs(y - 50) < SNAP
      if (v) x = 50
      if (h) y = 50
      setGuides({ v, h })
      patchText(d.id, (it) => ({ ...it, style: { ...it.style, x: Math.min(100, Math.max(0, x)), y: Math.min(100, Math.max(0, y)) } }))
    } else {
      const grow = ((p.x - d.x) / 100) * size.w * d.dir * 2
      patchText(d.id, (it) => ({ ...it, style: { ...it.style, fontSize: Math.max(8, Math.round(d.size * Math.max(0.2, (d.width + grow) / d.width))) } }))
    }
  }
  const end = () => {
    drag.current = null
    setGuides({ v: false, h: false })
  }
  const edited = texts.find((x) => x.id === editing)
  const current = texts.find((x) => x.id === active)
  const box = current && boxes[current.id]
  const k = size.h / 1080
  return (
    <div ref={root} className="cr-op-texts" onPointerDown={empty} onPointerMove={move} onPointerUp={end}>
      {overlay && <div className="cr-op-overlay" style={{ background: overlay.color, opacity: overlay.opacity / 100 }} />}
      <canvas ref={canvas} />
      {texts.map((x) => boxes[x.id] && x.id !== editing && (
        <div
          key={x.id}
          className={`cr-op-textbox${x.id === active ? ' is-active' : ''}`}
          style={{ left: boxes[x.id].left, top: boxes[x.id].top, width: boxes[x.id].width, height: boxes[x.id].height }}
          onPointerDown={(e) => start(e, { kind: 'move', id: x.id, x: pct(e).x, y: pct(e).y, sx: x.style.x, sy: x.style.y })}
          onPointerMove={move}
          onPointerUp={end}
          onDoubleClick={(e) => { e.stopPropagation(); setEditing(x.id) }}
        >
          {x.id === active && ['nw', 'ne', 'sw', 'se'].map((c) => (
            <span
              key={c}
              className={`cr-op-handle is-${c}`}
              onPointerDown={(e) => start(e, { kind: 'size', id: x.id, x: pct(e).x, size: x.style.fontSize, width: boxes[x.id].width, dir: c.endsWith('e') ? 1 : -1 })}
              onPointerMove={move}
              onPointerUp={end}
            />
          ))}
        </div>
      ))}
      {edited && boxes[edited.id] && (
        <textarea
          autoFocus
          className="cr-op-textedit"
          spellCheck={false}
          value={edited.text}
          placeholder={t('op.textPlaceholder')}
          onFocus={(e) => e.currentTarget.select()}
          onPointerDown={(e) => e.stopPropagation()}
          onChange={(e) => patchText(edited.id, (it) => ({ ...it, text: e.target.value }))}
          style={{
            left: boxes[edited.id].left, top: boxes[edited.id].top, width: boxes[edited.id].width, minHeight: boxes[edited.id].height,
            font: `${edited.style.fontWeight} ${edited.style.fontSize * k * (edited.style.scale ?? 100) / 100}px ${fontOf(edited.style)}`,
            lineHeight: edited.style.lineHeight ?? 1.4, letterSpacing: `${(edited.style.letterSpacing ?? 0) * k}px`, color: edited.style.color, caretColor: '#fff',
          }}
        />
      )}
      {guides.v && <i className="cr-op-guide-v" />}
      {guides.h && <i className="cr-op-guide-h" />}
      {current && box && !editing && (
        <div className="cr-op-texttools" style={{ left: box.left + box.width / 2, top: box.top - 12 }} onPointerDown={(e) => e.stopPropagation()}>
          <TextToolbar item={current} />
        </div>
      )}
    </div>
  )
}
