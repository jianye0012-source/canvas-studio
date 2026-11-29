import { useRef, useState, type PointerEvent } from 'react'
import { create } from 'zustand'

import type { Box } from '../videoOps'
import '../../../styles/video-tools.css'

type Pt = [number, number]

interface MarkState {
  boxes: Box[]
  undone: Box[]
  drawing: boolean
  set: (part: Partial<Omit<MarkState, 'set'>>) => void
}

export const useRegionMarks = create<MarkState>((set) => ({ boxes: [], undone: [], drawing: true, set }))

export const resetMarks = () => useRegionMarks.setState({ boxes: [], undone: [] })

const pct = (v: number) => `${v * 100}%`

export function RegionLayer() {
  const { boxes, drawing, set } = useRegionMarks()
  const start = useRef<Pt | null>(null)
  const [live, setLive] = useState<Box | null>(null)
  const local = (e: PointerEvent<HTMLDivElement>): Pt => {
    const r = e.currentTarget.getBoundingClientRect()
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]
  }
  const span = (a: Pt, b: Pt): Box => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])]
  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    start.current = local(e)
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (start.current) setLive(span(start.current, local(e)))
  }
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const from = start.current
    start.current = null
    setLive(null)
    if (!from) return
    const box = span(from, local(e))
    if (box[2] < 0.01 || box[3] < 0.01) return
    set({ boxes: [...useRegionMarks.getState().boxes, box], undone: [] })
  }
  return (
    <div className={`cr-mark nodrag nopan nowheel${drawing ? '' : ' is-idle'}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {[...boxes, ...(live ? [live] : [])].map(([x, y, w, h], i) => <span key={i} className="cr-mark-box" style={{ left: pct(x), top: pct(y), width: pct(w), height: pct(h) }} />)}
    </div>
  )
}
