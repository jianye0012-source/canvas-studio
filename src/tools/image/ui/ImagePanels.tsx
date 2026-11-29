import { lazy, Suspense, useRef, useState } from 'react'

import { t } from '../../../platform/i18n'
import type { Op } from '../../ops'
import { Go, Panel, ToolSlider } from '../../ui/Panel'
import '../../../styles/image-tools.css'

const AngleSphere = lazy(() => import('./AngleSphere'))

type Angles = { h: number; v: number; zoom: number; wide: boolean }

const PRESETS: [string, Angles | null, string][] = [
  ['custom', null, ''],
  ['fisheye', { h: 0, v: 30, zoom: 10, wide: true }, 'p2.angles.fisheyePrompt'],
  ['tilted', { h: 45, v: -30, zoom: 5, wide: false }, 'p2.angles.tiltedPrompt'],
  ['frontDown', { h: 0, v: 60, zoom: 5, wide: false }, ''],
  ['frontUp', { h: 0, v: -30, zoom: 5, wide: false }, ''],
  ['panoramicDown', { h: 45, v: 30, zoom: 0, wide: false }, ''],
  ['back', { h: 180, v: 0, zoom: 5, wide: false }, ''],
]
const START: Angles = { h: 0, v: 0, zoom: 5, wide: false }
const wrap = (h: number) => {
  const s = 15 * Math.round((((h % 360) + 360) % 360) / 15)
  return s >= 360 ? 0 : s
}
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const snap = (v: number) => clamp(Math.round(v / 15) * 15, -90, 90)

export function AnglePanel({ src, onApply }: { src: string; onApply: (op: Op) => void }) {
  const [a, setA] = useState<Angles>(START)
  const [preset, setPreset] = useState('custom')
  const [usePrompt, setUsePrompt] = useState(false)
  const [prompt, setPrompt] = useState('')
  const base = useRef(START)
  const set = (part: Partial<Angles>) => { setA((cur) => ({ ...cur, ...part })); setPreset('custom') }
  const pick = ([key, values, text]: (typeof PRESETS)[number]) => {
    setPreset(key)
    if (!values) return
    setA(values)
    setPrompt(text ? t(text) : '')
    setUsePrompt(!!text)
  }
  const shot = a.zoom <= 3 ? 'wide' : a.zoom <= 6 ? 'medium' : 'close'
  return (
    <Panel title={t('tb.angles.title')} className="cr-tp-angles">
      <div className="cr-tp-presets">
        {PRESETS.map((p) => <button key={p[0]} className={preset === p[0] ? 'is-active' : ''} onClick={() => pick(p)}>{t(`tb.angles.preset.${p[0]}`)}</button>)}
      </div>
      <div className="cr-tp-row">
        <div className="cr-tp-stage">
          <Suspense fallback={null}>
            <AngleSphere
              src={src}
              {...a}
              onStart={() => { base.current = a }}
              onDrag={(dx, dy) => set({ h: wrap(base.current.h + 0.8 * dx), v: clamp(base.current.v - 0.8 * dy, -90, 90) })}
              onEnd={() => setA((cur) => ({ ...cur, v: snap(cur.v) }))}
            />
          </Suspense>
          <button className="cr-tp-nudge is-up" onClick={() => set({ v: Math.min(60, snap(a.v) + 30) })}>‹</button>
          <button className="cr-tp-nudge is-down" onClick={() => set({ v: Math.max(-30, snap(a.v) - 30) })}>‹</button>
          <button className="cr-tp-nudge is-left" onClick={() => set({ h: wrap(a.h - 45) })}>‹</button>
          <button className="cr-tp-nudge is-right" onClick={() => set({ h: wrap(a.h + 45) })}>‹</button>
        </div>
        <div className="cr-tp-fields">
          <ToolSlider label={t('tb.angles.h')} min={0} max={345} step={15} value={a.h} onChange={(h) => set({ h })} shown={`${a.h}°`} />
          <ToolSlider label={t('tb.angles.v')} min={-90} max={90} step={15} value={Math.round(a.v)} onChange={(v) => set({ v })} shown={`${Math.round(a.v)}°`} />
          <ToolSlider label={t('tb.angles.zoom')} min={0} max={10} step={5} value={a.zoom} onChange={(zoom) => set({ zoom })} shown={t(`tb.angles.shot.${shot}`)} />
          <label className="cr-tp-toggle">
            <input type="checkbox" checked={a.wide} onChange={(e) => set({ wide: e.target.checked })} />{t('tb.angles.wide')}
          </label>
          <label className="cr-tp-toggle">
            <input type="checkbox" checked={usePrompt} onChange={(e) => setUsePrompt(e.target.checked)} />{t('tb.angles.prompt')}
          </label>
          {usePrompt && <textarea className="cr-side-search cr-tp-input" rows={3} value={prompt} placeholder={t('tb.angles.promptHint')} onChange={(e) => setPrompt(e.target.value)} />}
          <div className="cr-tp-foot">
            <button className="cr-tp-reset" onClick={() => { setA(START); setPreset('custom'); setUsePrompt(false); setPrompt('') }}>{t('tb.reset')}</button>
            <Go onClick={() => onApply({
              type: 'angles', h: a.h, zoom: a.zoom, v: clamp(Math.round(a.v), -30, 60),
              ...(a.wide ? { wide: true } : {}), ...(usePrompt && prompt.trim() ? { prompt: prompt.trim() } : {}),
            })} />
          </div>
        </div>
      </div>
    </Panel>
  )
}
