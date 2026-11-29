import { useRef, type PointerEvent as ReactPointerEvent } from 'react'

import { MARK_WIDTH, removeMark, SCALE_MAX, SCALE_MIN, updateMark, useStudioMarks, type StudioMark } from '../marks'
import { t } from '../../platform/i18n'
import { IconClose, IconRedo } from '../../ui/icons'

type Mode = 'move' | 'scale' | 'rotate'

interface Drag { mode: Mode; x: number; y: number; start: StudioMark; cx: number; cy: number; dist: number; angle: number }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const wrap = (deg: number) => (((deg % 360) + 540) % 360) - 180

function Item({ mark, active, live }: { mark: StudioMark; active: boolean; live: boolean }) {
  const drag = useRef<Drag | null>(null)
  const down = (e: ReactPointerEvent, mode: Mode) => {
    e.preventDefault()
    e.stopPropagation()
    if (!active) return useStudioMarks.setState({ active: mark.id })
    const r = (e.currentTarget.closest('.cr-p3s-marks') as HTMLElement).getBoundingClientRect()
    const [cx, cy] = [r.left + (mark.x / 100) * r.width, r.top + (mark.y / 100) * r.height]
    drag.current = { mode, x: e.clientX, y: e.clientY, start: mark, cx, cy, dist: Math.max(1, Math.hypot(e.clientX - cx, e.clientY - cy)), angle: Math.atan2(e.clientY - cy, e.clientX - cx) }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const r = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect()
    if (d.mode === 'move') return updateMark(mark.id, { x: clamp(d.start.x + ((e.clientX - d.x) / r.width) * 100, 0, 100), y: clamp(d.start.y + ((e.clientY - d.y) / r.height) * 100, 0, 100) })
    if (d.mode === 'rotate') return updateMark(mark.id, { rotation: wrap(d.start.rotation + ((Math.atan2(e.clientY - d.cy, e.clientX - d.cx) - d.angle) * 180) / Math.PI) })
    updateMark(mark.id, { scale: clamp((d.start.scale * Math.hypot(e.clientX - d.cx, e.clientY - d.cy)) / d.dist, SCALE_MIN, SCALE_MAX) })
  }
  const up = () => { drag.current = null }
  return (
    <div
      className={`cr-p3s-mark${active ? ' is-active' : ''}`}
      style={{ left: `${mark.x}%`, top: `${mark.y}%`, width: `${MARK_WIDTH * mark.scale * 100}cqh`, transform: `translate(-50%, -50%) rotate(${mark.rotation}deg)` }}
      onPointerDown={(e) => down(e, 'move')}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <img className={live ? 'is-live' : undefined} src={mark.asset} alt="" draggable={false} />
      {active && (
        <>
          {['tl', 'tr', 'bl', 'br'].map((c) => <i key={c} className={`is-${c}`} onPointerDown={(e) => down(e, 'scale')} />)}
          <button className="is-rotate" title={t('p3s.rotate')} onPointerDown={(e) => down(e, 'rotate')} onKeyDown={(e) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
            e.preventDefault()
            updateMark(mark.id, { rotation: wrap(mark.rotation + (e.key === 'ArrowLeft' ? -5 : 5)) })
          }}><IconRedo /></button>
          <button className="is-delete" title={t('p3s.delete')} onPointerDown={(e) => e.stopPropagation()} onClick={() => removeMark(mark.id)}><IconClose size={10} /></button>
        </>
      )}
    </div>
  )
}

export function MarkLayer() {
  const { items, active, live } = useStudioMarks()
  const order = [...items.filter((m) => m.id !== active), ...items.filter((m) => m.id === active)]
  return <div className="cr-p3s-marks">{order.map((m) => <Item key={m.id} mark={m} active={m.id === active} live={live} />)}</div>
}
