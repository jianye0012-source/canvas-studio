import { useState } from 'react'

import { t } from '../platform/i18n'
import { Popover } from '../ui/Popover'
import { ASPECT_RATIOS } from './exportVideo'
import { Field, SliderRow } from './panels/fields'
import { useTimeline } from './timelineState'
import '../styles/director3d.css'

const RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9']

export function ExportSettings({ duration }: { duration: number }) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const [open, setOpen] = useState(false)
  const { exportDuration, exportAspect, fps, set } = useTimeline()
  const length = Math.min(exportDuration ?? duration, duration)
  return (
    <>
      <button ref={setAnchor} className="d3t-icon-btn" onClick={() => setOpen(!open)} aria-label={t('d3m.export.settings')} title={t('d3m.export.settings')}>
        <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M3 5.5h8M15 5.5h2M3 14.5h2M9 14.5h8" />
          <circle cx="13" cy="5.5" r="2" />
          <circle cx="7" cy="14.5" r="2" />
        </svg>
      </button>
      <Popover anchor={anchor} open={open} onClose={() => setOpen(false)} placement="top" className="d3-menu d3m-export">
        <div className="d3t-menu-title">{t('d3m.export.settings')}</div>
        <Field label={t('d3m.export.duration')}>
          <SliderRow value={length} min={0.5} max={duration} step={0.1} digits={1} suffix="s" wide onChange={(v) => set({ exportDuration: Math.round(v * 10) / 10 })} />
        </Field>
        <div className="d3m-hint">{t('d3m.export.durationHelp')}</div>
        <Field label={t('d3m.export.aspect')}>
          <div className="d3t-chips">
            <button className={exportAspect === null ? 'is-on' : ''} onClick={() => set({ exportAspect: null })}>{t('d3m.export.sceneAspect')}</button>
            {RATIOS.map((r) => <button key={r} className={exportAspect === ASPECT_RATIOS[r] ? 'is-on' : ''} onClick={() => set({ exportAspect: ASPECT_RATIOS[r] })}>{r}</button>)}
          </div>
        </Field>
        <Field label={t('d3m.export.fps')}>
          <div className="d3t-chips">
            {([30, 60] as const).map((f) => <button key={f} className={fps === f ? 'is-on' : ''} onClick={() => set({ fps: f })}>{t('d3t.fps', f)}</button>)}
          </div>
        </Field>
      </Popover>
    </>
  )
}
