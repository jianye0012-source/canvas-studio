import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'

import { IconChevronRight, IconClose } from './icons'

const STEP = 0.06
const clampZoom = (z: number) => Math.min(5, Math.max(0.5, z))

interface View { zoom: number; x: number; y: number }

const REST: View = { zoom: 1, x: 0, y: 0 }

interface Props { src: string; kind: 'image' | 'video'; onClose: () => void; list?: string[]; startAt?: number; onTime?: (time: number) => void }

export function Lightbox({ src, kind, onClose: done, list = [src], startAt, onTime }: Props) {
  const film = useRef<HTMLVideoElement>(null)
  const onClose = () => {
    if (film.current && shown === src) onTime?.(film.current.currentTime)
    done()
  }
  const [at, setAt] = useState(() => Math.max(0, list.indexOf(src)))
  const [view, setView] = useState(REST)
  const root = useRef<HTMLDivElement>(null)
  const grip = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const shown = list[at] ?? src
  const still = kind === 'image'
  const step = (by: number) => {
    if (!list[at + by]) return
    setAt(at + by)
    setView(REST)
  }

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') onClose()
      else step(e.key === 'ArrowLeft' ? -1 : 1)
    }
    document.addEventListener('keydown', key, true)
    return () => document.removeEventListener('keydown', key, true)
  })

  useEffect(() => {
    const el = root.current
    if (!el || !still) return
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      if (!e.ctrlKey && !e.metaKey) return setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }))
      const box = el.getBoundingClientRect()
      const [px, py] = [e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2]
      setView((v) => {
        const zoom = clampZoom(v.zoom + (e.deltaY > 0 ? -STEP : STEP))
        const k = zoom / v.zoom
        return { zoom, x: px - (px - v.x) * k, y: py - (py - v.y) * k }
      })
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [still])

  const down = (e: PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    grip.current = { x: e.clientX - view.x, y: e.clientY - view.y, moved: false }
  }
  const move = (e: PointerEvent) => {
    const g = grip.current
    if (!g) return
    g.moved = true
    setView({ ...view, x: e.clientX - g.x, y: e.clientY - g.y })
  }

  return createPortal(
    <div ref={root} className="cr-lightbox" onClick={onClose} onContextMenu={(e) => e.preventDefault()}>
      {still ? (
        <img
          src={shown}
          draggable={false}
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={() => setView(REST)}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={() => { grip.current = null }}
        />
      ) : (
        <video
          ref={film}
          src={shown}
          controls
          autoPlay
          loop
          onClick={(e) => e.stopPropagation()}
          onLoadedMetadata={(e) => { if (startAt && shown === src && startAt < e.currentTarget.duration) e.currentTarget.currentTime = startAt }}
        />
      )}
      {list[at - 1] && <button className="cr-lightbox-step is-prev" onClick={(e) => { e.stopPropagation(); step(-1) }}><IconChevronRight size={22} /></button>}
      {list[at + 1] && <button className="cr-lightbox-step" onClick={(e) => { e.stopPropagation(); step(1) }}><IconChevronRight size={22} /></button>}
      <button className="cr-lightbox-close" onClick={onClose}><IconClose size={22} /></button>
    </div>,
    document.body,
  )
}
