import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'

import { t } from '../../platform/i18n'
import { loadImage, uploadCanvas } from '../../platform/media'
import { ADJUST_TABS, createAdjuster, FILTERS, NEUTRAL, ONE_SIDED, type Adjust, type AdjustTab, type Adjuster } from '../adjust'
import { addVersion, setTool, stageVersion, useOpening } from '../store'
import { toast } from '../../ui/Toast'

const useAdjust = create<{ values: Adjust; filter: string | null; failed: boolean }>(() => ({ values: NEUTRAL, filter: null, failed: false }))

let surface: HTMLCanvasElement | null = null

const LABELS: Record<string, string> = { blackAndWhite: 'BlackAndWhite' }
const cap = (s: string) => LABELS[s] ?? s[0].toUpperCase() + s.slice(1)

export function AdjustCanvas() {
  const ref = useRef<HTMLCanvasElement>(null)
  const engine = useRef<Adjuster | null>(null)
  const values = useAdjust((s) => s.values)
  const src = useOpening((s) => stageVersion(s)?.url ?? '')
  useEffect(() => {
    useAdjust.setState({ values: NEUTRAL, filter: null, failed: false })
    let live = true
    loadImage(src).then((img) => {
      if (!live || !ref.current) return
      engine.current = createAdjuster(ref.current, img)
      if (!engine.current) return useAdjust.setState({ failed: true })
      surface = ref.current
      engine.current.draw(useAdjust.getState().values)
    }, () => { if (live) useAdjust.setState({ failed: true }) })
    return () => {
      live = false
      engine.current?.dispose()
      engine.current = null
      surface = null
    }
  }, [src])
  useEffect(() => engine.current?.draw(values), [values])
  return <canvas ref={ref} className="cr-op-adjust-canvas" />
}

function Slider({ name, value, min, onChange }: { name: string; value: number; min: number; onChange: (v: number) => void }) {
  const at = ((value - min) / (100 - min)) * 100
  const [a, b] = min ? [Math.min(50, at), Math.max(50, at)] : [0, at]
  return (
    <label className="cr-op-slider">
      <span>{t(`op.adjust${cap(name)}`)}</span>
      <b>{value}</b>
      <input
        type="range"
        min={min}
        max={100}
        value={value}
        style={{ background: `linear-gradient(90deg, var(--chip-hover) ${a}%, var(--accent) ${a}%, var(--accent) ${b}%, var(--chip-hover) ${b}%)` }}
        onChange={(e) => onChange(Number(e.target.value))}
        onDoubleClick={() => onChange(0)}
      />
    </label>
  )
}

export function AdjustPanel() {
  const { values, filter, failed } = useAdjust()
  const [tab, setTab] = useState<AdjustTab>('light')
  const [busy, setBusy] = useState(false)
  const apply = async () => {
    const v = stageVersion(useOpening.getState())
    if (!v || !surface) return
    setBusy(true)
    try {
      const url = await uploadCanvas(surface, 'opening-color.png')
      setTool('select')
      addVersion({ source: 'adjust', kind: 'image', url, base: v.url, origin: v.origin })
      toast(t('op.versionSaved'))
    } catch (e) {
      toast(e instanceof Error ? e.message : t('op.uploadFailed'), true)
    } finally {
      setBusy(false)
    }
  }
  if (failed) return <div className="cr-op-adjust"><p className="cr-op-adjust-none">{t('op.adjustUnsupported')}</p></div>
  return (
    <div className="cr-op-adjust" onPointerDown={(e) => e.stopPropagation()}>
      <section>
        <h4>{t('op.adjustPresets')}</h4>
        <div className="cr-op-filters">
          {Object.keys(FILTERS).map((f) => (
            <button key={f} className={filter === f ? 'is-active' : ''} onClick={() => useAdjust.setState({ values: { ...NEUTRAL, ...FILTERS[f] }, filter: f })}>
              {t(`op.adjustPreset${cap(f)}`)}
            </button>
          ))}
        </div>
      </section>
      <div className="cr-op-adjust-tabs">
        {(Object.keys(ADJUST_TABS) as AdjustTab[]).map((k) => <button key={k} className={tab === k ? 'is-active' : ''} onClick={() => setTab(k)}>{t(`op.adjustTab${cap(k)}`)}</button>)}
      </div>
      <div className="cr-op-adjust-list">
        {ADJUST_TABS[tab].map((k) => (
          <Slider
            key={k}
            name={k}
            value={values[k]}
            min={ONE_SIDED.includes(k) ? 0 : -100}
            onChange={(v) => useAdjust.setState((s) => ({ values: { ...s.values, [k]: v }, filter: null }))}
          />
        ))}
      </div>
      <footer>
        <button onClick={() => useAdjust.setState({ values: NEUTRAL, filter: null })}>{t('op.adjustReset')}</button>
        <button className="is-primary" disabled={busy} onClick={() => void apply()}>{busy ? <span className="cr-spinner cr-spinner-sm" /> : t('op.apply')}</button>
      </footer>
    </div>
  )
}
