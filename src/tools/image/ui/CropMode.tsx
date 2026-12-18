import { useRef, type PointerEvent } from 'react'
import { create } from 'zustand'

import { deriveOp, label } from '../../../canvas/derive'
import { t } from '../../../platform/i18n'
import { IconClose } from '../../../ui/icons'
import { attempt } from '../../../ui/Toast'
import { useTool } from '../../mode'
import { Sep } from '../../ui/Bar'
import type { ToolProps } from '../../ui/tools'
import { cropRect } from '../../video/videoEdit'
import { dragBox, GRIPS, INSET, RATIOS, ratioBox, shapeOf, WHOLE, type Box, type Grip, type Ratio } from '../cropBox'
import { cropBox } from '../transform'
import '../../../styles/image-tools.css'

interface CropState { box: Box; ratio: Ratio; dims: [number, number] | null }

const useCrop = create<CropState>(() => ({ box: WHOLE, ratio: 'original', dims: null }))

export function openCrop(node: string, mode: 'crop' | 'videoCrop', dims: [number, number] | null) {
  useCrop.setState(mode === 'crop' ? { box: WHOLE, ratio: 'original', dims } : { box: INSET, ratio: 'free', dims })
  useTool.getState().open(node, mode)
}

const clamp = (v: number) => Math.min(1, Math.max(0, v))

export function CropLayer() {
  const { box, ratio, dims } = useCrop()
  const frame = useRef<HTMLDivElement>(null)
  const drag = useRef<{ grip: Grip; x: number; y: number; box: Box } | null>(null)
  const local = (e: PointerEvent) => {
    const r = frame.current!.getBoundingClientRect()
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) }
  }
  const down = (grip: Grip) => (e: PointerEvent) => {
    e.stopPropagation()
    frame.current!.setPointerCapture(e.pointerId)
    drag.current = { grip, ...local(e), box }
  }
  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const r = frame.current!.getBoundingClientRect()
    const free = d.grip !== 'move' && d.grip.length === 1 && ratio !== 'free'
    useCrop.setState({ box: dragBox(d.grip, d, d.box, local(e), shapeOf(ratio, dims), [r.width, r.height]), ...(free ? { ratio: 'free' as const } : {}) })
  }
  const up = () => { drag.current = null }
  return (
    <div ref={frame} className="cr-crop cr-crop-layer nodrag nopan nowheel" onPointerDown={(e) => e.stopPropagation()} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div className="cr-crop-box" style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }} onPointerDown={down('move')}>
        {GRIPS.map((g) => <i key={g} className={`cr-crop-grip is-${g}`} onPointerDown={down(g)} />)}
      </div>
    </div>
  )
}

function Ratios() {
  const { ratio, dims } = useCrop()
  const pick = (r: Ratio) => useCrop.setState({ ratio: r, ...(ratioBox(r, dims) ? { box: ratioBox(r, dims)! } : {}) })
  return <>{RATIOS.map((r) => <button key={r} className={`cr-tb-btn${r === ratio ? ' is-active' : ''}`} onClick={() => pick(r)}>{r.includes(':') ? r : t(`crop.${r}`)}</button>)}</>
}

function Size({ size }: { size: [number, number] | null }) {
  return <span className="cr-tb-label">{size ? size.join(' × ') : ''}</span>
}

export function ImageCropBar({ node, src }: ToolProps) {
  const { box, dims } = useCrop()
  const close = useTool((s) => s.close)
  const apply = (focus: boolean) => { close(); attempt(cropBox(node, src, box, focus)) }
  return (
    <>
      <button className="cr-tb-icon" title={t('crop.close')} aria-label={t('crop.close')} onClick={close}><IconClose size={12} /></button>
      <Sep />
      <Ratios />
      <Sep />
      <Size size={dims && [Math.round(box.w * dims[0]), Math.round(box.h * dims[1])]} />
      <button className="cr-tb-btn" onClick={() => apply(true)}>{t('crop.focus')}</button>
      <button className="cr-tb-btn cr-nt-apply" onClick={() => apply(false)}>{t('crop.apply')}</button>
    </>
  )
}

export function VideoCropBar({ node }: ToolProps) {
  const { box, dims } = useCrop()
  const close = useTool((s) => s.close)
  const rect = dims && cropRect(box, dims[0], dims[1])
  const apply = () => {
    close()
    if (rect) deriveOp(node, { type: 'cropVideo', ...rect }, label('tools.crop'), 'video', true)
  }
  return (
    <>
      <button className="cr-tb-icon" title={t('crop.close')} aria-label={t('crop.close')} onClick={close}><IconClose size={12} /></button>
      <Sep />
      <Ratios />
      <Sep />
      <Size size={rect && [rect.w, rect.h]} />
      <button className="cr-tb-btn cr-nt-apply" onClick={apply}>{t('crop.apply')}</button>
    </>
  )
}
