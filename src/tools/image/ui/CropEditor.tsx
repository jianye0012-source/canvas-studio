import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../../../platform/i18n'
import { imageDims } from '../../../platform/media'
import { IconClose } from '../../../ui/icons'
import { dragBox, GRIPS, INSET, RATIOS, ratioBox, shapeOf, type Box, type Grip, type Ratio } from '../cropBox'

interface Props {
  src: string
  onApply: (box: Box) => void
  onClose: () => void
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function CropEditor({ src, onApply, onClose }: Props) {
  const frame = useRef<HTMLDivElement>(null)
  const drag = useRef<{ grip: Grip; x: number; y: number; box: Box } | null>(null)
  const [dims, setDims] = useState<[number, number] | null>(null)
  const [ratio, setRatio] = useState<Ratio>('free')
  const [box, setBox] = useState<Box>(INSET)

  useEffect(() => { void imageDims(src).then(setDims) }, [src])

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onClose])

  const local = (e: PointerEvent) => {
    const r = frame.current!.getBoundingClientRect()
    return { x: clamp((e.clientX - r.left) / r.width, 0, 1), y: clamp((e.clientY - r.top) / r.height, 0, 1) }
  }

  const pickRatio = (r: Ratio) => {
    setRatio(r)
    const next = ratioBox(r, dims)
    if (next) setBox(next)
  }

  const down = (grip: Grip) => (e: PointerEvent) => {
    e.stopPropagation()
    frame.current!.setPointerCapture(e.pointerId)
    drag.current = { grip, ...local(e), box }
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    if (d.grip !== 'move' && d.grip.length === 1 && ratio !== 'free') setRatio('free')
    const r = frame.current!.getBoundingClientRect()
    setBox(dragBox(d.grip, d, d.box, local(e), shapeOf(ratio, dims), [r.width, r.height]))
  }
  const up = () => { drag.current = null }

  const px = dims ? `${Math.round(box.w * dims[0])} × ${Math.round(box.h * dims[1])}` : ''

  return createPortal(
    <div className="cr-dialog-mask cr-mask-editor">
      <div className="cr-mask-stage">
        {dims && (
          <div ref={frame} className="cr-mask-frame cr-crop" style={{ aspectRatio: `${dims[0]} / ${dims[1]}` }} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
            <img src={src} draggable={false} />
            <div className="cr-crop-box" style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }} onPointerDown={down('move')}>
              {GRIPS.map((g) => <i key={g} className={`cr-crop-grip is-${g}`} onPointerDown={down(g)} />)}
            </div>
          </div>
        )}
      </div>
      <div className="cr-mask-bar">
        <div className="cr-side-tabs">
          {RATIOS.map((r) => <button key={r} className={r === ratio ? 'is-active' : ''} onClick={() => pickRatio(r)}>{r.includes(':') ? r : t(`crop.${r}`)}</button>)}
        </div>
        <span className="cr-mask-hint">{px}</span>
        <span className="cr-gen-fill" />
        <button className="cr-nt-apply cr-mask-apply" onClick={() => onApply(box)}>{t('crop.apply')}</button>
        <button className="cr-lightbox-close cr-mask-close" onClick={onClose}><IconClose size={20} /></button>
      </div>
    </div>,
    document.body,
  )
}
