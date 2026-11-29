import { useEffect, useRef, useState, type PointerEvent } from 'react'

import { t } from '../../../platform/i18n'
import { IconClose } from '../../../ui/icons'
import '../../../styles/video-tools.css'

export type Range = [number, number]

const FRAMES = 10
const round = (v: number) => Math.round(v * 10) / 10

function useStrip(src: string) {
  const [frames, setFrames] = useState<string[]>([])
  useEffect(() => {
    let live = true
    const v = document.createElement('video')
    v.muted = true
    v.preload = 'auto'
    const c = document.createElement('canvas')
    const shots: string[] = []
    v.onloadedmetadata = () => {
      c.height = 72
      c.width = Math.round((72 * v.videoWidth) / v.videoHeight)
      v.currentTime = 0
    }
    v.onseeked = () => {
      if (!live) return
      c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height)
      shots.push(c.toDataURL('image/jpeg', 0.6))
      setFrames([...shots])
      if (shots.length < FRAMES) v.currentTime = (v.duration * shots.length) / FRAMES
    }
    v.src = src
    return () => { live = false; v.removeAttribute('src') }
  }, [src])
  return frames
}

function usePlayhead(id: string) {
  const [at, setAt] = useState(0)
  useEffect(() => {
    const v = document.querySelector<HTMLVideoElement>(`.react-flow__node[data-id="${id}"] video`)
    if (!v) return
    const tick = () => setAt(v.currentTime)
    v.addEventListener('timeupdate', tick)
    return () => v.removeEventListener('timeupdate', tick)
  }, [id])
  return at
}

const HALF = 0.5

const snapped = (v: number) => {
  const near = HALF * Math.round(v / HALF)
  return Math.abs(v - near) <= 0.1 ? near : v
}

interface ClipBarProps {
  id: string
  src: string
  length: number
  ranges: Range[]
  max: number
  min?: number
  longest?: number
  span?: number
  snap?: boolean
  grid?: boolean
  onSeek?: (at: number) => void
  onChange: (ranges: Range[]) => void
}

export function ClipBar({ id, src, length, ranges, max, min = 1, longest = Infinity, span, snap, grid, onSeek, onChange }: ClipBarProps) {
  const frames = useStrip(src)
  const head = usePlayhead(id)
  const strip = useRef<HTMLDivElement>(null)
  const drag = useRef<{ i: number; edge: 'start' | 'end' | 'body'; from: number; base: Range } | null>(null)
  const timeAt = (x: number) => {
    const r = strip.current!.getBoundingClientRect()
    return Math.min(length, Math.max(0, ((x - r.left) / r.width) * length))
  }
  const bounds = (i: number, list: Range[]): Range => [i > 0 ? list[i - 1][1] : 0, i < list.length - 1 ? list[i + 1][0] : length]
  const add = (e: PointerEvent<HTMLDivElement>) => {
    onSeek?.(timeAt(e.clientX))
    if (ranges.length >= max || !length) return
    const at = timeAt(e.clientX)
    const list = [...ranges, [at, at] as Range].sort((a, b) => a[0] - b[0])
    const i = list.findIndex((r) => r[0] === at && r[1] === at)
    const [lo, hi] = bounds(i, list)
    if (hi - lo < min) return
    const size = Math.min(hi - lo, longest, span ?? Math.max(min, length / 5))
    const start = Math.min(hi - size, Math.max(lo, at - size / 2))
    list[i] = [round(start), round(start + size)]
    onChange(list)
  }
  const grab = (e: PointerEvent, i: number, edge: 'start' | 'end' | 'body') => {
    e.stopPropagation()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    drag.current = { i, edge, from: timeAt(e.clientX), base: ranges[i] }
  }
  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const [lo, hi] = bounds(d.i, ranges)
    const delta = timeAt(e.clientX) - d.from
    const edge = (v: number) => (snap ? snapped(v) : v)
    let [a, b] = d.base
    if (d.edge === 'start') a = Math.min(b - min, Math.max(lo, b - longest, edge(a + delta)))
    else if (d.edge === 'end') b = Math.max(a + min, Math.min(hi, a + longest, edge(b + delta)))
    else {
      const shift = Math.min(hi - b, Math.max(lo - a, delta))
      a += shift
      b += shift
    }
    if (d.edge !== 'end') onSeek?.(round(a))
    onChange(ranges.map((r, j) => (j === d.i ? [round(a), round(b)] : r)))
  }
  const pct = (v: number) => `${(v / (length || 1)) * 100}%`
  const ticks = grid && length > 0 ? Array.from({ length: Math.floor(length / HALF) }, (_, i) => (i + 1) * HALF).filter((v) => v < length) : []
  return (
    <div className="cr-clipbar nodrag nopan nowheel">
      <div ref={strip} className={`cr-clipbar-strip${ranges.length < max ? ' is-open' : ''}`} onPointerDown={add} onPointerMove={move} onPointerUp={() => { drag.current = null }}>
        <div className="cr-clipbar-frames">{frames.map((f, i) => <img key={i} src={f} alt="" draggable={false} />)}</div>
        {ticks.map((v) => <i key={v} className="cr-clipbar-tick" style={{ left: pct(v) }} />)}
        {ranges.map(([a, b], i) => (
          <div key={i} className="cr-clipbar-range" style={{ left: pct(a), width: pct(b - a) }} onPointerDown={(e) => grab(e, i, 'body')}>
            <span className="cr-clipbar-handle is-start" onPointerDown={(e) => grab(e, i, 'start')} />
            <b>{t('clip.seconds', (b - a).toFixed(1))}</b>
            {max > 1 && <button title={t('clip.remove')} onPointerDown={(e) => e.stopPropagation()} onClick={() => onChange(ranges.filter((_, j) => j !== i))}><IconClose size={10} /></button>}
            <span className="cr-clipbar-handle is-end" onPointerDown={(e) => grab(e, i, 'end')} />
          </div>
        ))}
        <i className="cr-clipbar-head" style={{ left: pct(head) }} />
      </div>
    </div>
  )
}
