import { useEffect, useRef, useState, type PointerEvent } from 'react'

import type { ReelNode } from '../canvas/store'
import { IconPause, IconPlay } from '../ui/icons'
import { fitTrim, initialTrim, stamp, TRIM_MIN, useRange, useTryRate } from '../audio/trim'
import { useActiveTool } from '../tools/mode'
import { usePlayhead } from './VideoPlayer'
import { MissingSource, useSourceState } from './MissingSource'

const BARS = 96
const HANDLE_PX = 12
const EDGE = 0.02

function peaksOf(buffer: AudioBuffer): number[] {
  const data = buffer.getChannelData(0)
  const step = Math.floor(data.length / BARS)
  const peaks = Array.from({ length: BARS }, (_, i) => {
    let max = 0
    for (let j = i * step; j < (i + 1) * step; j++) max = Math.max(max, Math.abs(data[j]))
    return max
  })
  const top = Math.max(...peaks) || 1
  return peaks.map((p) => p / top)
}

export function AudioWave({ node, src, tools = true }: { node: ReelNode; src: string; tools?: boolean }) {
  const audio = useRef<HTMLAudioElement>(null)
  const host = useRef<HTMLDivElement>(null)
  /** decoding a whole track costs real memory and CPU: wait until the card is near the viewport */
  const [near, setNear] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [peaks, setPeaks] = useState<number[]>([])
  const [length, setLength] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = usePlayhead(audio, playing)
  const trimming = useActiveTool(node.id) === 'trim' && tools
  const range = useRange((s) => s.range)
  const grip = useRef<{ part: 'start' | 'end' | 'body'; from: number; range: [number, number]; moved: boolean } | null>(null)
  const [source, failed] = useSourceState(src)
  const rate = useTryRate((s) => s[node.id] ?? 1)
  const heading = useRef(false)
  useEffect(() => { if (audio.current) audio.current.playbackRate = rate }, [rate])

  useEffect(() => {
    const el = host.current
    if (!el) return
    if (typeof IntersectionObserver === 'undefined') { setNear(true); return }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      setNear(true)
      observer.disconnect()
    }, { rootMargin: '200px' })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!near) return
    let live = true
    fetch(src)
      .then((r) => r.arrayBuffer())
      .then((data) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(data))
      .then((buffer) => { if (live) { setPeaks(peaksOf(buffer)); setLength(buffer.duration) } })
      .catch(() => { if (live) { setPeaks([]); failed() } })
    return () => { live = false }
  }, [near, src, failed])

  useEffect(() => {
    const c = canvas.current!
    c.width = Math.round(c.clientWidth * devicePixelRatio)
    c.height = Math.round(c.clientHeight * devicePixelRatio)
    const g = c.getContext('2d')!
    const w = c.width / BARS
    g.fillStyle = 'rgba(255, 255, 255, 0.35)'
    peaks.forEach((p, i) => {
      const h = Math.max(2 * devicePixelRatio, p * c.height * 0.9)
      g.fillRect(i * w + w * 0.25, (c.height - h) / 2, w * 0.5, h)
    })
  }, [peaks])

  useEffect(() => {
    if (!trimming || !length) return
    useRange.setState({ range: initialTrim(length) })
    return () => useRange.setState({ range: null })
  }, [trimming, length])

  const at = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * length
  }
  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    const v = at(e)
    if (trimming && range) {
      const reach = (HANDLE_PX / e.currentTarget.getBoundingClientRect().width) * length
      const part = Math.abs(v - range[0]) <= reach ? 'start' : Math.abs(v - range[1]) <= reach ? 'end' : v > range[0] && v < range[1] ? 'body' : null
      grip.current = part && { part, from: v, range, moved: false }
      return
    }
    seek(v)
  }
  const seek = (v: number) => {
    audio.current!.currentTime = v
    setTime(v)
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const g = grip.current
    if (!g) return
    const v = at(e)
    const [a, b] = g.range
    g.moved = true
    const next: [number, number] = g.part === 'start' ? [Math.max(0, Math.min(v, b - TRIM_MIN)), b]
      : g.part === 'end' ? [a, Math.min(length, Math.max(v, a + TRIM_MIN))]
        : [Math.max(0, Math.min(length - (b - a), a + v - g.from)), 0]
    if (g.part === 'body') next[1] = next[0] + b - a
    useRange.setState({ range: next })
    if (time < next[0] || time > next[1]) seek(next[0])
  }
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const g = grip.current
    grip.current = null
    if (!g || !range) return
    if (g.part === 'body' && !g.moved) return seek(at(e))
    useRange.setState({ range: fitTrim(range, length) })
    if (g.part !== 'body') seek(range[0])
  }
  const within = trimming && range
  const toggle = () => {
    const a = audio.current!
    if (!a.paused) return a.pause()
    if (within && (a.currentTime < range[0] || a.currentTime >= range[1] - EDGE)) a.currentTime = range[0]
    void a.play()
  }
  const tick = (now: number) => {
    const a = audio.current!
    if (within && !a.paused && now >= range[1] - EDGE) {
      a.pause()
      seek(range[0])
    } else if (!playing) setTime(now)
  }
  const pct = (v: number) => `${length ? (v / length) * 100 : 0}%`
  if (source === 'missing') return <MissingSource />
  return (
    <div ref={host} className={`cr-wave${trimming ? ' is-trimming' : ''}`}>
      <audio ref={audio} src={src} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onTimeUpdate={(e) => tick(e.currentTarget.currentTime)} />
      <div className={`cr-wave-box${trimming ? ' nodrag nopan nowheel' : ''}`} onPointerDown={trimming ? down : undefined} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <canvas ref={canvas} />
        {trimming && range && (
          <>
            <span className="cr-wave-dim" style={{ left: 0, width: pct(range[0]) }} />
            <span className="cr-wave-dim" style={{ left: pct(range[1]), right: 0 }} />
            <span className="cr-wave-sel" style={{ left: pct(range[0]), width: `calc(${pct(range[1])} - ${pct(range[0])})` }}><i /><i /><b>{(range[1] - range[0]).toFixed(2)} s</b></span>
          </>
        )}
        <span
          className="cr-wave-head nodrag nopan"
          style={{ left: pct(time) }}
          onPointerDown={(e) => { if (trimming) return; e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); heading.current = true }}
          onPointerMove={(e) => {
            if (!heading.current) return
            const r = e.currentTarget.parentElement!.getBoundingClientRect()
            seek(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * length)
          }}
          onPointerUp={() => { heading.current = false }}
        />
      </div>
      <div className="cr-wave-foot">
        <span>{stamp(time / rate)} / {stamp(length / rate)}</span>
        <button className="cr-wave-play nodrag" onClick={toggle}>{playing ? <IconPause size={12} /> : <IconPlay size={12} />}</button>
      </div>
    </div>
  )
}
