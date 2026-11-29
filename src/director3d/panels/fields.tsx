import { useEffect, useRef, useState, type ReactNode } from 'react'

import { t } from '../../platform/i18n'
import { IconCheck, IconChevron } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import type { Vec3 } from '../model'

const fmt = (n: number, digits = 2) => String(Math.round(n * 10 ** digits) / 10 ** digits)

export function NumberBox({ value, onChange, step = 0.1, digits = 2, prefix, suffix, onDrag }: {
  value: number; onChange: (v: number) => void; step?: number; digits?: number; prefix?: string; suffix?: string; onDrag?: (v: number, transient: boolean) => void
}) {
  const [text, setText] = useState<string | null>(null)
  const commit = () => {
    const n = Number(text)
    if (text !== null && text.trim() !== '' && Number.isFinite(n)) onChange(n)
    setText(null)
  }
  const drag = (e: React.PointerEvent) => {
    if (!onDrag) return
    e.preventDefault()
    const start = { x: e.clientX, value }
    let last = value
    const move = (ev: PointerEvent) => {
      last = Math.round((start.value + (ev.clientX - start.x) * step) / step) * step
      onDrag(last, true)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      onDrag(last, false)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  return (
    <label className="d3-num">
      {prefix && <span className={onDrag ? 'd3-num-axis is-drag' : 'd3-num-axis'} onPointerDown={drag} aria-label={onDrag ? t('d3.axisDrag', prefix) : undefined}>{prefix}</span>}
      <input
        value={text ?? fmt(value, digits) + (suffix ?? '')}
        onFocus={(e) => { setText(fmt(value, digits)); requestAnimationFrame(() => e.target.select()) }}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') { setText(null); e.currentTarget.blur() }
        }}
      />
    </label>
  )
}

export function Vec3Field({ label, value, onChange, step = 0.1, digits = 2 }: { label: string; value: Vec3; onChange: (v: Vec3, transient: boolean) => void; step?: number; digits?: number }) {
  return (
    <div className="d3-field">
      <div className="d3-label">{label}</div>
      <div className="d3-vec">
        {(['x', 'y', 'z'] as const).map((k) => (
          <NumberBox key={k} prefix={k.toUpperCase()} value={value[k]} step={step} digits={digits}
            onChange={(n) => onChange({ ...value, [k]: n }, false)} onDrag={(n, transient) => onChange({ ...value, [k]: n }, transient)} />
        ))}
      </div>
    </div>
  )
}

export function SliderRow({ label, value, min, max, step = 1, digits = 0, suffix, onChange, wide }: {
  label?: string; value: number; min: number; max: number; step?: number; digits?: number; suffix?: string; wide?: boolean; onChange: (v: number, transient: boolean) => void
}) {
  const pct = ((value - min) / (max - min)) * 100
  return (
    <div className={`d3-slider${wide ? ' is-wide' : ''}`}>
      {label && <span className="d3-slider-label">{label}</span>}
      <input type="range" min={min} max={max} step={step} value={value} style={{ '--pct': `${pct}%` } as React.CSSProperties}
        onChange={(e) => onChange(Number(e.target.value), true)} onPointerUp={(e) => onChange(Number((e.target as HTMLInputElement).value), false)}
        onKeyUp={(e) => onChange(Number((e.target as HTMLInputElement).value), false)} />
      <NumberBox value={value} digits={digits} suffix={suffix} onChange={(n) => onChange(Math.min(max, Math.max(min, n)), false)} />
    </div>
  )
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label?: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className={`d3-toggle${on ? ' is-on' : ''}`} onClick={() => onChange(!on)}><i /></button>
}

export function Select<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const [open, setOpen] = useState(false)
  const current = options.find((o) => o.value === value)
  return (
    <>
      <button ref={setAnchor} type="button" className="d3-select" onClick={() => setOpen(!open)}>
        <span>{current?.label ?? ''}</span><IconChevron size={12} />
      </button>
      <Popover anchor={anchor} open={open} onClose={() => setOpen(false)} placement="bottom" className="d3-menu">
        {options.map((o) => (
          <button key={o.value} className="cr-menu-item" onClick={() => { onChange(o.value); setOpen(false) }}>
            <span>{o.label}</span>{o.value === value && <IconCheck size={14} />}
          </button>
        ))}
      </Popover>
    </>
  )
}

export function Field({ label, children, extra }: { label: ReactNode; children: ReactNode; extra?: ReactNode }) {
  return (
    <div className="d3-field">
      <div className="d3-label">{label}{extra}</div>
      {children}
    </div>
  )
}

export function TextField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value)
  const focused = useRef(false)
  useEffect(() => { if (!focused.current) setText(value) }, [value])
  return (
    <input className="d3-text" value={text} onChange={(e) => setText(e.target.value)}
      onFocus={() => { focused.current = true }}
      onBlur={() => { focused.current = false; if (text.trim() && text !== value) onChange(text.trim()); else setText(value) }}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
  )
}

export function Tabs<T extends string>({ value, tabs, onChange }: { value: T; tabs: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="d3-tabs">
      {tabs.map((tab) => <button key={tab.id} className={tab.id === value ? 'is-on' : ''} onClick={() => onChange(tab.id)}>{tab.label}</button>)}
    </div>
  )
}
