import type { CSSProperties } from 'react'

import type { Control, Values } from '../retouch'
import { t } from '../../platform/i18n'

interface Props { label: string; value: number; min: number; max?: number; onChange: (v: number) => void }

export function StudioSlider({ label, value, min, max = 100, onChange }: Props) {
  return (
    <label className="cr-cs-slider">
      <span><b>{label}</b><small onDoubleClick={() => onChange(0)}>{value}</small></span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        aria-label={label}
        style={{ '--p': `${((value - min) / (max - min)) * 100}%`, '--z': `${((0 - min) / (max - min)) * 100}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  )
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="cr-cs-toggle">
      <b>{label}</b>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}

export function Controls({ list, values, onChange }: { list: Control[]; values: Values; onChange: (v: Values) => void }) {
  const set = (k: string, v: number) => onChange({ ...values, [k]: v })
  return (
    <>
      {list.flatMap((c) => {
        if (c.toggle && !c.part) return [<Toggle key={c.key} label={t(`cs.r.${c.key}`)} on={!!values[c.key]} onChange={(on) => set(c.key, on ? 100 : 0)} />]
        if (!c.part) return [<StudioSlider key={c.key} label={t(`cs.r.${c.key}`)} min={c.min} max={c.max} value={values[c.key] ?? 0} onChange={(v) => set(c.key, v)} />]
        return (['l', 'r'] as const).map((s) => c.toggle
          ? <Toggle key={`${c.key}.${s}`} label={t('cs.r.side', t(`cs.r.${c.key}`), t(`cs.r.side.${s}`))} on={!!values[`${c.key}.${s}`]} onChange={(on) => set(`${c.key}.${s}`, on ? 100 : 0)} />
          : (
            <StudioSlider
              key={`${c.key}.${s}`}
              label={t('cs.r.side', t(`cs.r.${c.key}`), t(`cs.r.side.${s}`))}
              min={c.min}
              max={c.max}
              value={values[`${c.key}.${s}`] ?? 0}
              onChange={(v) => set(`${c.key}.${s}`, v)}
            />
          ))
      })}
    </>
  )
}
