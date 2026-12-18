import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { create } from 'zustand'

import { gridBoard, gridGroup } from '../../../canvas/board'
import { cropGrid } from '../transform'
import { t } from '../../../platform/i18n'
import { run as runJob } from '../../../generation/jobs'
import type { ReelNode } from '../../../canvas/store'
import { IconCheck, IconChevron, IconClose } from '../../../ui/icons'
import { Popover } from '../../../ui/Popover'
import { toast } from '../../../ui/Toast'
import { Sep } from '../../ui/Bar'
import { IconHd, IconSplitGrid } from '../../ui/icons'
import { useTool } from '../../mode'
import '../../../styles/image-tools.css'

interface GridState {
  xs: number[]
  ys: number[]
  picked: number[]
  preset: boolean
  set: (part: Partial<Omit<GridState, 'set'>>) => void
}

type Cell = { r: number; c: number }

const even = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n)

const useGrid = create<GridState>((set) => ({ xs: even(2), ys: even(2), picked: [], preset: true, set }))

export function openGrid(node: string, cols: number, rows: number, preset = true) {
  useGrid.setState({ xs: even(cols), ys: even(rows), picked: [], preset })
  useTool.getState().open(node, 'split')
}

const FACTORS: (2 | 4)[] = [2, 4]
const FACTOR_KEY = 'comfyreel-grid-upscale'

function readFactor(): 2 | 4 {
  try { return localStorage.getItem(FACTOR_KEY) === '4' ? 4 : 2 } catch { return 2 }
}

function saveFactor(f: 2 | 4) {
  try { localStorage.setItem(FACTOR_KEY, String(f)) } catch { }
}

function rect(a: Cell, b: Cell, cols: number): number[] {
  const out = []
  for (let r = Math.min(a.r, b.r); r <= Math.max(a.r, b.r); r++) for (let c = Math.min(a.c, b.c); c <= Math.max(a.c, b.c); c++) out.push(r * cols + c)
  return out
}

const uneven = (lines: number[]) => lines.some((v, i) => Math.abs(v - i / (lines.length - 1)) > 1e-6)

export function GridLayer() {
  const { xs, ys, picked, set } = useGrid()
  const root = useRef<HTMLDivElement>(null)
  const line = useRef<{ axis: 'x' | 'y'; i: number; id: number } | null>(null)
  const frame = useRef(0)
  const sweep = useRef<{ from: Cell; base: number[] } | null>(null)
  const dragged = useRef(false)
  const [shift, setShift] = useState(false)
  const [anchor, setAnchor] = useState<Cell | null>(null)
  const [hover, setHover] = useState<Cell | null>(null)
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null)
  const cols = xs.length - 1
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Shift') setShift(e.type === 'keydown') }
    const blur = () => setShift(false)
    document.addEventListener('keydown', key)
    document.addEventListener('keyup', key)
    addEventListener('blur', blur)
    return () => {
      document.removeEventListener('keydown', key)
      document.removeEventListener('keyup', key)
      removeEventListener('blur', blur)
      cancelAnimationFrame(frame.current)
    }
  }, [])
  useEffect(() => { if (!shift) setAnchor(null) }, [shift])
  const preview = shift && anchor && hover ? rect(anchor, hover, cols) : []

  const click = (e: MouseEvent, cell: Cell) => {
    e.stopPropagation()
    if (dragged.current) return void (dragged.current = false)
    const i = cell.r * cols + cell.c
    const { picked: now } = useGrid.getState()
    if (!e.shiftKey) return set({ picked: now.includes(i) ? now.filter((p) => p !== i) : [...now, i] })
    if (!anchor) {
      setAnchor(cell)
      return set({ picked: now.includes(i) ? now : [...now, i] })
    }
    set({ picked: [...new Set([...now, ...rect(anchor, cell, cols)])] })
    setAnchor(null)
  }
  const press = (e: MouseEvent, cell: Cell) => {
    e.stopPropagation()
    if (e.button !== 0 || e.shiftKey) return
    sweep.current = { from: cell, base: useGrid.getState().picked }
    dragged.current = false
  }
  const enter = (cell: Cell) => {
    setHover(cell)
    const s = sweep.current
    if (!s) return
    dragged.current = true
    set({ picked: [...new Set([...s.base, ...rect(s.from, cell, cols)])] })
  }
  const release = () => { sweep.current = null }

  const grab = (e: PointerEvent, axis: 'x' | 'y', i: number) => {
    if (e.button > 0) return
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    line.current = { axis, i, id: e.pointerId }
  }
  const drag = (e: PointerEvent) => {
    const d = line.current
    if (!d || d.id !== e.pointerId) return
    const r = root.current!.getBoundingClientRect()
    const size = d.axis === 'x' ? r.width : r.height
    const v = (d.axis === 'x' ? e.clientX - r.left : e.clientY - r.top) / size
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      const lines = d.axis === 'x' ? useGrid.getState().xs : useGrid.getState().ys
      const gap = Math.min(10 / size, (lines[d.i + 1] - lines[d.i - 1]) / 2)
      const next = lines.map((l, j) => (j === d.i ? Math.min(lines[j + 1] - gap, Math.max(lines[j - 1] + gap, v)) : l))
      set(d.axis === 'x' ? { xs: next } : { ys: next })
    })
  }
  const drop = (e: PointerEvent) => { if (line.current?.id === e.pointerId) line.current = null }

  const pct = (v: number) => `${v * 100}%`
  return (
    <div ref={root} className="cr-grid nodrag nopan nowheel" onPointerDown={(e) => e.stopPropagation()} onMouseUp={release} onMouseLeave={() => { sweep.current = null; setHover(null); setTip(null) }}>
      {ys.slice(0, -1).flatMap((y, r) => xs.slice(0, -1).map((x, c) => {
        const i = r * cols + c
        const on = picked.includes(i)
        const over = hover?.r === r && hover.c === c
        return (
          <div
            key={i}
            className={`cr-grid-cell${on ? ' is-picked' : ''}${over ? ' is-hover' : ''}${preview.includes(i) ? ' is-range' : ''}`}
            style={{ left: pct(x), top: pct(y), width: pct(xs[c + 1] - x), height: pct(ys[r + 1] - y) }}
            onClick={(e) => click(e, { r, c })}
            onMouseDown={(e) => press(e, { r, c })}
            onMouseEnter={() => enter({ r, c })}
            onMouseMove={(e) => setTip({ x: e.clientX + 12, y: e.clientY + 12 })}
          >
            {(on || preview.includes(i)) && <span>{r + 1}-{c + 1}</span>}
          </div>
        )
      }))}
      {xs.slice(1, -1).map((x, i) => (
        <span
          key={`x${i}`}
          className="cr-grid-line is-v"
          style={{ left: pct(x) }}
          onPointerDown={(e) => grab(e, 'x', i + 1)}
          onPointerMove={drag}
          onPointerUp={drop}
          onPointerCancel={drop}
        />
      ))}
      {ys.slice(1, -1).map((y, i) => (
        <span
          key={`y${i}`}
          className="cr-grid-line is-h"
          style={{ top: pct(y) }}
          onPointerDown={(e) => grab(e, 'y', i + 1)}
          onPointerMove={drag}
          onPointerUp={drop}
          onPointerCancel={drop}
        />
      ))}
      {(uneven(xs) || uneven(ys)) && <button className="cr-grid-reset" onClick={(e) => { e.stopPropagation(); set({ xs: even(cols), ys: even(ys.length - 1) }) }}>{t('grid.reset')}</button>}
      {tip && <div className="cr-grid-tip" style={{ left: tip.x, top: tip.y }}>{t('p2.grid.shiftHint')}</div>}
    </div>
  )
}

export function GridPicker({ onPick }: { onPick: (cols: number, rows: number) => void }) {
  const [at, setAt] = useState<[number, number]>([0, 0])
  return (
    <div className="cr-grid-picker">
      <header><span>{t('p2.grid.custom')}</span><b>{at[0] ? `${at[0]} x ${at[1]}` : ''}</b></header>
      <div onMouseLeave={() => setAt([0, 0])}>
        {Array.from({ length: 25 }, (_, i) => {
          const [c, r] = [(i % 5) + 1, Math.floor(i / 5) + 1]
          return <button key={i} className={c <= at[0] && r <= at[1] ? 'is-on' : ''} onMouseEnter={() => setAt([c, r])} onClick={() => onPick(c, r)} />
        })}
      </div>
    </div>
  )
}

function HdButton({ value, busy, disabled, onPick }: { value: 2 | 4; busy: boolean; disabled: boolean; onPick: (f: 2 | 4) => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <button ref={ref} className={`cr-tb-btn cr-grid-factor${open ? ' is-open' : ''}`} disabled={disabled} title={t('grid.hdTip')} onClick={() => setOpen(!open)}>
        <IconHd /><span>{busy ? t('p2.grid.busy') : t('p2.grid.hdGo')}</span><IconChevron />
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} placement="bottom" className="cr-me-menu">
        {FACTORS.map((f) => (
          <button key={f} className={`cr-menu-item${f === value ? ' is-active' : ''}`} onClick={() => { onPick(f); setOpen(false) }}>
            <span>{t('p2.grid.hdTimes', f)}</span>{f === value && <IconCheck size={14} />}
          </button>
        ))}
      </Popover>
    </>
  )
}

export function GridBar({ node, src }: { node: ReelNode; src: string }) {
  const { xs, ys, picked, preset } = useGrid()
  const close = useTool((s) => s.close)
  const [busy, setBusy] = useState<'group' | 'hd' | 'canvas' | null>(null)
  const [factor, setFactor] = useState(readFactor)
  const [cols, rows] = [xs.length - 1, ys.length - 1]
  const send = async () => {
    setBusy('canvas')
    try {
      const cells = [...picked].sort((a, b) => a - b)
      const ids = gridGroup(node, (await cropGrid(src, xs, ys, cells)).parts, ({ r, c }) => t('grid.sentCell', r + 1, c + 1))
      toast(t('grid.sent', ids.length))
      close()
    } catch (e) {
      toast(e instanceof Error ? e.message : t('p2.grid.groupFailed'), true)
    } finally {
      setBusy(null)
    }
  }
  const run = async (hd: boolean, factor: 2 | 4 = 2) => {
    setBusy(hd ? 'hd' : 'group')
    toast(t(hd ? 'p2.grid.hdBusy' : 'p2.grid.groupBusy'))
    try {
      const cells = [...picked].sort((a, b) => a - b)
      const story = cols === rows && (cols === 2 || cols === 3)
      const ids = gridBoard(node, await cropGrid(src, xs, ys, cells), xs, ys, uneven(xs) || uneven(ys), ({ url, r, c }) => (hd
        ? { outputs: [url], op: { type: 'upscale', factor, image: url }, name: t('grid.hdCell', r + 1, c + 1) }
        : { outputs: [url], name: t('grid.cell', r + 1, c + 1), ...(story ? { prompt: t('parity.gridCellPrompt', r + 1, c + 1) } : {}) }), t(hd ? 'grid.hdGroup' : 'grid.group', cells.length))
      if (hd) ids.forEach((id) => void runJob(id))
      toast(hd ? t('p2.grid.hdDone', ids.length) : t('p2.grid.groupDone'))
      close()
    } catch (e) {
      toast(hd ? t('p2.grid.hdFailed') : e instanceof Error ? e.message : t('p2.grid.groupFailed'), true)
    } finally {
      setBusy(null)
    }
  }
  return (
    <>
      <button className="cr-tb-icon" title={t('grid.exit')} aria-label={t('grid.exit')} onClick={close}><IconClose size={12} /></button>
      <Sep />
      <span className="cr-tb-icon" title={preset ? t('p2.grid.title', cols * rows) : t('grid.title', cols, rows)}><IconSplitGrid /></span>
      <Sep />
      <span className="cr-tb-label">{picked.length ? t('grid.picked', picked.length) : t('p2.grid.pickHint')}</span>
      <button className="cr-tb-btn" disabled={!picked.length || busy === 'group'} title={t('grid.groupTip')} onClick={() => void run(false)}>
        <IconSplitGrid />
        <span>{busy === 'group' ? t('p2.grid.busy') : t('grid.groupGo')}</span>
      </button>
      <button className="cr-tb-btn" disabled={!picked.length || !!busy} title={t('grid.sendTip')} onClick={() => void send()}>
        <span>{busy === 'canvas' ? t('p2.grid.busy') : t('grid.send')}</span>
      </button>
      <Sep />
      <HdButton value={factor} busy={busy === 'hd'} disabled={!picked.length || !!busy} onPick={(f) => { setFactor(f); saveFactor(f); void run(true, f) }} />
    </>
  )
}
