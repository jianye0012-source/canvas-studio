import type { CSSProperties } from 'react'

import { ratioOf } from '../models'

interface OptionsProps<T> {
  title: string
  values: T[]
  value: T
  label: (v: T) => string
  onPick: (v: T) => void
  grid?: boolean
}

export function Options<T extends string | number>({ title, values, value, label, onPick, grid }: OptionsProps<T>) {
  return (
    <section>
      <h4>{title}</h4>
      <div className={grid ? 'cr-opt-grid' : 'cr-opt-row'}>
        {values.map((v) => (
          <button key={String(v)} className={v === value ? 'is-active' : ''} onClick={() => onPick(v)}>
            {grid && <span className="cr-ratio-box" style={ratioBox(ratioOf(String(v)))} />}
            {label(v)}
          </button>
        ))}
      </div>
    </section>
  )
}

function ratioBox(r: number) {
  const k = 14 / Math.max(r, 1)
  return { width: Math.round(r * k), height: Math.round(k) }
}

interface SliderProps {
  title: string
  tip?: string
  min: number
  max: number
  step: number
  value: number
  unit: string
  onChange: (v: number) => void
}

export function OptionSlider({ title, tip, min, max, step, value, unit, onChange }: SliderProps) {
  const clamp = (v: number) => Math.min(max, Math.max(min, v))
  const fill = { '--fill': `${((value - min) / (max - min)) * 100}%` } as CSSProperties
  return (
    <section>
      <h4 title={tip}>{title}</h4>
      <div className="cr-slider">
        <input type="range" min={min} max={max} step={step} value={value} style={fill} onChange={(e) => onChange(Number(e.target.value))} />
        <input type="number" min={min} max={max} step={step} value={value} onChange={(e) => e.target.value && onChange(clamp(Number(e.target.value)))} />
        <span>{unit}</span>
      </div>
    </section>
  )
}
