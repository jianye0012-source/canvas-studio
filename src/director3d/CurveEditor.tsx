import { useRef, useState } from 'react'

import { t } from '../platform/i18n'
import type { SpeedCurve } from './model'
import { SPEED_PRESETS, curveOf, ease } from './timeline'

const SIZE = 180
const PAD = 16
const PRESETS = Object.keys(SPEED_PRESETS) as Exclude<SpeedCurve['preset'], 'custom'>[]

const px = (v: number) => PAD + v * SIZE
const py = (v: number) => PAD + (1 - v) * SIZE

export function CurveEditor({ curve, onChange, onClose }: { curve: SpeedCurve | undefined; onChange: (c: SpeedCurve) => void; onClose: () => void }) {
  const [value, setValue] = useState<SpeedCurve>(curve ?? curveOf('linear'))
  const svg = useRef<SVGSVGElement>(null)
  const update = (next: SpeedCurve) => {
    setValue(next)
    onChange(next)
  }
  const drag = (handle: 1 | 2) => (e: React.PointerEvent) => {
    const el = e.currentTarget as SVGElement
    el.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => {
      const r = svg.current!.getBoundingClientRect()
      const x = Math.min(1, Math.max(0, (ev.clientX - r.left - PAD) / SIZE))
      const y = Math.min(1.5, Math.max(-0.5, 1 - (ev.clientY - r.top - PAD) / SIZE))
      const r3 = (n: number) => Math.round(n * 100) / 100
      setValue((v) => {
        const next = { ...v, preset: 'custom' as const, ...(handle === 1 ? { x1: r3(x), y1: r3(y) } : { x2: r3(x), y2: r3(y) }) }
        onChange(next)
        return next
      })
    }
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
  }
  const path = Array.from({ length: 41 }, (_, i) => `${i ? 'L' : 'M'}${px(i / 40)},${py(ease(value, i / 40))}`).join('')
  return (
    <div className="d3t-curve" onPointerDown={(e) => e.stopPropagation()}>
      <div className="d3t-curve-head">
        <span>{t('d3t.curveTitle')}</span>
        <button className="d3t-icon-btn" onClick={onClose} aria-label={t('d3t.close')}>×</button>
      </div>
      <div className="d3t-curve-presets">
        {PRESETS.map((p) => (
          <button key={p} className={value.preset === p ? 'is-on' : ''} onClick={() => update(curveOf(p))}>{t(`d3t.curve.${p}`)}</button>
        ))}
      </div>
      <svg ref={svg} width={SIZE + PAD * 2} height={SIZE + PAD * 2}>
        <rect x={PAD} y={PAD} width={SIZE} height={SIZE} className="d3t-curve-box" />
        <line x1={px(0)} y1={py(0)} x2={px(value.x1)} y2={py(value.y1)} className="d3t-curve-arm" />
        <line x1={px(1)} y1={py(1)} x2={px(value.x2)} y2={py(value.y2)} className="d3t-curve-arm" />
        <path d={path} className="d3t-curve-line" />
        <circle cx={px(value.x1)} cy={py(value.y1)} r={6} className="d3t-curve-handle" onPointerDown={drag(1)} />
        <circle cx={px(value.x2)} cy={py(value.y2)} r={6} className="d3t-curve-handle" onPointerDown={drag(2)} />
      </svg>
      <div className="d3t-curve-values">cubic-bezier({value.x1}, {value.y1}, {value.x2}, {value.y2})</div>
    </div>
  )
}
