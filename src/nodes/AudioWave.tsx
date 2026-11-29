import { useEffect, useRef, useState, type PointerEvent } from 'react'

import type { ReelNode } from '../canvas/store'
import { IconPause, IconPlay } from '../ui/icons'
import { fitTrim, initialTrim, stamp, useRange } from '../audio/trim'
import { useActiveTool } from '../tools/mode'
import { usePlayhead } from './VideoPlayer'

const BARS = 96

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
  const canvas = useRef<HTMLCanvasElement>(null)
  const [peaks, setPeaks] = useState<number[]>([])
  const [length, setLength] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = usePlayhead(audio, playing)
  const trimming = useActiveTool(node.id) === 'trim' && tools
  const range = useRange((s) => s.range)
  const anchor = useRef<number | null>(null)

  useEffect(() => {
    let live = true
    fetch(src)
      .then((r) => r.arrayBuffer())
      .then((data) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(data))
      .then((buffer) => { if (live) { setPeaks(peaksOf(buffer)); setLength(buffer.duration) } })
      .catch(() => setPeaks([]))
    return () => { live = false }
  }, [src])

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
    if (trimming) {
      anchor.current = v
      useRange.setState({ range: null })
      return
    }
    audio.current!.currentTime = v
    setTime(v)
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (anchor.current === null) return
    const v = at(e)
    useRange.setState({ range: [Math.min(anchor.current, v), Math.max(anchor.current, v)] })
  }
  const up = () => {
    if (anchor.current !== null && range) useRange.setState({ range: fitTrim(range, length) })
    anchor.current = null
  }
  const toggle = () => {
    const a = audio.current!
    if (a.paused) void a.play()
    else a.pause()
  }
  const pct = (v: number) => `${length ? (v / length) * 100 : 0}%`
  return (
    <div className={`cr-wave${trimming ? ' is-trimming' : ''}`}>
      <audio ref={audio} src={src} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onTimeUpdate={(e) => !playing && setTime(e.currentTarget.currentTime)} />
      <div className="cr-wave-box nodrag nopan nowheel" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <canvas ref={canvas} />
        {trimming && range && (
          <>
            <span className="cr-wave-dim" style={{ left: 0, width: pct(range[0]) }} />
            <span className="cr-wave-dim" style={{ left: pct(range[1]), right: 0 }} />
            <span className="cr-wave-sel" style={{ left: pct(range[0]), width: `calc(${pct(range[1])} - ${pct(range[0])})` }}><b>{(range[1] - range[0]).toFixed(2)} s</b></span>
          </>
        )}
        <span className="cr-wave-head" style={{ left: pct(time) }} />
      </div>
      <div className="cr-wave-foot">
        <span>{stamp(time)} / {stamp(length)}</span>
        <button className="cr-wave-play nodrag" onClick={toggle}>{playing ? <IconPause size={12} /> : <IconPlay size={12} />}</button>
      </div>
    </div>
  )
}
