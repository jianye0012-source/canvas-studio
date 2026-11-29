import { useEffect, useRef, useState } from 'react'

import { filmstrip } from '../../timeline/sources'

export function useThumbs(src: string, count: number) {
  const [thumbs, setThumbs] = useState<string[]>([])
  useEffect(() => {
    let live = true
    void filmstrip(src).then(({ frames }) => {
      if (live && frames.length) setThumbs(Array.from({ length: count }, (_, i) => frames[Math.min(frames.length - 1, Math.floor((i * frames.length) / count))]))
    })
    return () => { live = false }
  }, [src, count])
  return thumbs
}

interface Props { src: string; duration: number; at: number; onSeek: (t: number) => void; label: string }

export function FrameTrack({ src, duration, at, onSeek, label }: Props) {
  const thumbs = useThumbs(src, 11)
  const ref = useRef<HTMLDivElement>(null)
  const seek = (x: number) => {
    const r = ref.current!.getBoundingClientRect()
    onSeek(Math.min(1, Math.max(0, (x - r.left) / r.width)) * Math.max(0, duration - 0.05))
  }
  const left = duration > 0 ? (at / duration) * 100 : 0
  return (
    <div
      ref={ref}
      className="cr-op-track"
      role="slider"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(at)}
      tabIndex={0}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); seek(e.clientX) }}
      onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) seek(e.clientX) }}
      onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') onSeek(Math.min(duration, Math.max(0, at + (e.key === 'ArrowLeft' ? -0.1 : 0.1)))) }}
    >
      <div className="cr-op-track-thumbs">{Array.from({ length: 11 }, (_, i) => thumbs[i] ? <img key={i} src={thumbs[i]} alt="" draggable={false} /> : <span key={i} />)}</div>
      <div className="cr-op-track-box" style={{ left: `calc(${left}% - ${(left / 100) * 48}px)` }} />
    </div>
  )
}
