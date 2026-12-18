import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import type { ReelNode } from '../../canvas/store'
import { IconPause, IconPlay, KIND_ICONS } from '../../ui/icons'
import '../../styles/refs.css'

const PREVIEW_MS = 200
const PREVIEW_PX = 160

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export const textTip = (text: string) => text.split('\n').filter((l) => l.trim()).join('\n').slice(0, 200)

function Preview({ anchor, src, video }: { anchor: HTMLElement; src: string; video: boolean }) {
  const r = anchor.getBoundingClientRect()
  const style = { left: Math.max(8, r.left + r.width / 2 - PREVIEW_PX / 2 - 4), bottom: innerHeight - r.top + 8 }
  return createPortal(
    <div className="cr-ref-preview" style={style}>
      {video ? <video src={src} muted autoPlay loop playsInline /> : <img src={src} />}
    </div>,
    document.body,
  )
}

function AudioThumb({ src }: { src: string }) {
  const [length, setLength] = useState(0)
  const [playing, setPlaying] = useState(false)
  const audio = useRef<HTMLAudioElement | null>(null)
  useEffect(() => {
    const a = new Audio()
    a.preload = 'metadata'
    a.onloadedmetadata = () => { if (Number.isFinite(a.duration)) setLength(a.duration) }
    a.onended = () => setPlaying(false)
    a.src = src
    audio.current = a
    return () => { a.pause(); a.removeAttribute('src') }
  }, [src])
  const stop = () => { const a = audio.current; if (a) { a.pause(); a.currentTime = 0 } setPlaying(false) }
  const toggle = () => {
    const a = audio.current
    if (!a) return
    if (playing) return stop()
    a.currentTime = 0
    void a.play().then(() => setPlaying(true), () => setPlaying(false))
  }
  const Icon = KIND_ICONS.audio
  return (
    <span className="cr-ref-media" onMouseLeave={stop}>
      <Icon size={18} />
      <span className="cr-ref-play" onMouseDown={(e) => e.stopPropagation()} onClick={toggle}>{playing ? <IconPause size={10} /> : <IconPlay size={10} />}</span>
      {length > 0 && <i>{clock(length)}</i>}
    </span>
  )
}

export function ThumbMedia({ node, src, timed }: { node: ReelNode; src: string | null; timed: boolean }) {
  const box = useRef<HTMLSpanElement>(null)
  const [length, setLength] = useState(0)
  const [hover, setHover] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  if (node.type === 'audio' && src) return <AudioThumb src={src} />
  const Icon = KIND_ICONS[node.type!]
  if (!src || (node.type !== 'image' && node.type !== 'video')) return <Icon size={18} />
  const video = node.type === 'video'
  return (
    <span
      ref={box}
      className="cr-ref-media"
      onMouseEnter={() => { timer.current = window.setTimeout(() => setHover(true), PREVIEW_MS) }}
      onMouseLeave={() => { clearTimeout(timer.current); setHover(false) }}
    >
      {video ? <video src={src} muted preload="metadata" draggable={false} onLoadedMetadata={(e) => setLength(e.currentTarget.duration)} /> : <img src={src} draggable={false} />}
      {video && <span className="cr-ref-mark"><IconPlay size={8} /></span>}
      {video && timed && Number.isFinite(length) && length > 0 && <i>{clock(length)}</i>}
      {hover && box.current && <Preview anchor={box.current} src={src} video={video} />}
    </span>
  )
}
