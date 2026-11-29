import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../../../platform/i18n'
import { imageDims } from '../../../platform/media'
import { IconClose } from '../../../ui/icons'

export interface Box { x: number; y: number; w: number; h: number }

const RATIOS: [string, number | null][] = [['free', null], ['1:1', 1], ['16:9', 16 / 9], ['9:16', 9 / 16], ['4:3', 4 / 3], ['3:4', 3 / 4]]
const MIN = 0.02

interface Props {
  src: string
  onApply: (box: Box, focus: boolean) => void
  onClose: () => void
  focusable?: boolean
  /** The size the result will really have, when it is not simply the box in pixels. */
  pixels?: (box: Box) => [number, number]
}

export function CropEditor({ src, onApply, onClose, focusable = true, pixels }: Props) {
  const frame = useRef<HTMLDivElement>(null)
  const drag = useRef<{ mode: 'new' | 'move'; x: number; y: number; box: Box } | null>(null)
  const [dims, setDims] = useState<[number, number] | null>(null)
  const [ratio, setRatio] = useState<number | null>(null)
  const [box, setBox] = useState<Box>({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 })

  useEffect(() => { void imageDims(src).then(setDims) }, [src])

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onClose])

  const local = (e: PointerEvent) => {
    const r = frame.current!.getBoundingClientRect()
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }
  }

  const fit = (b: Box): Box => {
    if (!ratio || !dims) return b
    const k = ratio * (dims[1] / dims[0])
    const h = Math.min(b.h, b.w / k, 1 - b.y)
    return { ...b, w: h * k, h }
  }

  const pickRatio = (r: number | null) => {
    setRatio(r)
    if (!r || !dims) return
    const k = r * (dims[1] / dims[0])
    const [w, h] = k >= 1 ? [1, 1 / k] : [k, 1]
    setBox({ x: (1 - w) / 2, y: (1 - h) / 2, w, h })
  }

  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = local(e)
    const inside = p.x > box.x && p.x < box.x + box.w && p.y > box.y && p.y < box.y + box.h
    drag.current = { mode: inside ? 'move' : 'new', x: p.x, y: p.y, box }
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const p = local(e)
    if (d.mode === 'move') {
      setBox({ ...d.box, x: Math.min(1 - d.box.w, Math.max(0, d.box.x + p.x - d.x)), y: Math.min(1 - d.box.h, Math.max(0, d.box.y + p.y - d.y)) })
      return
    }
    setBox(fit({ x: Math.min(d.x, p.x), y: Math.min(d.y, p.y), w: Math.max(MIN, Math.abs(p.x - d.x)), h: Math.max(MIN, Math.abs(p.y - d.y)) }))
  }
  const up = () => { drag.current = null }

  const px = dims ? (pixels?.(box) ?? [Math.round(box.w * dims[0]), Math.round(box.h * dims[1])]).join(' × ') : ''

  return createPortal(
    <div className="cr-dialog-mask cr-mask-editor">
      <div className="cr-mask-stage">
        {dims && (
          <div ref={frame} className="cr-mask-frame cr-crop" style={{ aspectRatio: `${dims[0]} / ${dims[1]}` }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
            <img src={src} draggable={false} />
            <div className="cr-crop-box" style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }} />
          </div>
        )}
      </div>
      <div className="cr-mask-bar">
        <div className="cr-side-tabs">
          {RATIOS.map(([label, r]) => <button key={label} className={r === ratio ? 'is-active' : ''} onClick={() => pickRatio(r)}>{label === 'free' ? t('crop.free') : label}</button>)}
        </div>
        <span className="cr-mask-hint">{px}</span>
        <span className="cr-gen-fill" />
        {focusable && <button className="cr-chip" onClick={() => onApply(box, true)}>{t('crop.focus')}</button>}
        <button className="cr-nt-apply cr-mask-apply" onClick={() => onApply(box, false)}>{t('crop.apply')}</button>
        <button className="cr-lightbox-close cr-mask-close" onClick={onClose}><IconClose size={20} /></button>
      </div>
    </div>,
    document.body,
  )
}
