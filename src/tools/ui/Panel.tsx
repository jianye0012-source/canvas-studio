import { useReactFlow } from '@xyflow/react'
import { useEffect, useRef, type ReactNode } from 'react'

import { t } from '../../platform/i18n'
import { IconClose } from '../../ui/icons'
import { useTool } from '../mode'

const DOCK = 96
const TOP = 72

export function Panel({ title, className = '', children }: { title: string; className?: string; children: ReactNode }) {
  const close = useTool((s) => s.close)
  const ref = useRef<HTMLDivElement>(null)
  const flow = useReactFlow()
  useEffect(() => {
    const el = ref.current!
    const fit = () => {
      const r = el.getBoundingClientRect()
      const over = Math.min(r.bottom - (window.innerHeight - DOCK), r.top - TOP)
      if (over <= 0) return
      const { x, y, zoom } = flow.getViewport()
      void flow.setViewport({ x, y: y - over, zoom }, { duration: 200 })
    }
    const watch = new ResizeObserver(fit)
    watch.observe(el)
    return () => watch.disconnect()
  }, [flow])
  return (
    <div ref={ref} className={`cr-tp ${className}`}>
      <header><b>{title}</b><button title={t('tb.close')} onClick={close}><IconClose size={16} /></button></header>
      {children}
    </div>
  )
}

interface SliderProps { label: string; min: number; max: number; step?: number; value: number; onChange: (v: number) => void; shown: string }

export function ToolSlider({ label, min, max, step = 1, value, onChange, shown }: SliderProps) {
  return (
    <label className="cr-tp-slider">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <em>{shown}</em>
    </label>
  )
}

export function Chips<T extends string | number>({ values, value, label, onPick }: { values: T[]; value: T; label: (v: T) => string; onPick: (v: T) => void }) {
  return (
    <div className="cr-tp-chips">
      {values.map((v) => <button key={String(v)} className={v === value ? 'is-active' : ''} onClick={() => onPick(v)}>{label(v)}</button>)}
    </div>
  )
}

export function Go({ label, disabled, onClick }: { label?: string; disabled?: boolean; onClick: () => void }) {
  return <button className="cr-tp-go" disabled={disabled} onClick={onClick}>{label ?? t('tools.generate')}</button>
}
