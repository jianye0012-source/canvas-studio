import { useState, type ReactNode } from 'react'

import { t } from '../../platform/i18n'
import type { ImageSettings, VideoSettings } from '../settings'
import { imageSize } from '../size'
import { kindNode, useReel, type NodeOf } from '../../canvas/store'
import { stroke } from '../../ui/icons'
import '../../styles/generation.css'

const MAX_SEED = 2147483647

const IconDice = () => stroke(15, <><rect x="3.5" y="3.5" width="13" height="13" rx="3" /><path d="M7 7h.01M13 7h.01M10 10h.01M7 13h.01M13 13h.01" strokeWidth="2.4" /></>)

function check(raw: string, min: number, max: number, low: string, high: string): string {
  if (raw.trim() === '') return ''
  const v = Number(raw)
  if (!Number.isInteger(v)) return t('params.integer')
  return v < min ? low : v > max ? high : ''
}

function Field({ label, value, placeholder, error, onChange, children }: { label: string; value: string; placeholder: string; error: string; onChange: (v: string) => void; children?: ReactNode }) {
  return (
    <div className="cr-params-row">
      <span>{label}</span>
      <div className={`cr-params-input${error ? ' is-error' : ''}`}>
        <input inputMode="numeric" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
        {children}
      </div>
      {error && <small>{error}</small>}
    </div>
  )
}

export function SeedParam({ node }: { node: NodeOf<'video'> }) {
  const s = node.data.settings
  const [seed, setSeed] = useState(s.seed === undefined || s.seed < 0 ? '' : String(s.seed))
  const set = (part: Partial<VideoSettings>) => useReel.getState().patch(node.id, { settings: { ...kindNode(node.id, 'video')!.data.settings, ...part } })
  const error = seed.trim() === '-1' ? '' : check(seed, 0, MAX_SEED, t('params.seedRange'), t('params.seedRange'))
  const edit = (v: string) => {
    setSeed(v)
    if (v.trim() === '' || v.trim() === '-1') set({ seed: undefined })
    else if (!check(v, 0, MAX_SEED, 'x', 'x')) set({ seed: Number(v) })
  }
  return (
    <div className="cr-params">
      <Field label={t('params.seed')} value={seed} placeholder={t('params.random')} error={error} onChange={edit}>
        <button title={t('params.dice')} onClick={() => edit(String(Math.floor(Math.random() * MAX_SEED)))}><IconDice /></button>
      </Field>
    </div>
  )
}

export function GenParams({ node }: { node: NodeOf<'image'> }) {
  const s = node.data.settings
  const [seed, setSeed] = useState(s.seed === undefined || s.seed < 0 ? '' : String(s.seed))
  const [steps, setSteps] = useState(s.steps === undefined ? '' : String(s.steps))
  const [w, h] = s.size ?? imageSize({ ...s, size: undefined })
  const [size, setSize] = useState([String(w), String(h)])
  const set = (part: Partial<ImageSettings>) => useReel.getState().patch(node.id, { settings: { ...kindNode(node.id, 'image')!.data.settings, ...part } })
  const seedError = seed.trim() === '-1' ? '' : check(seed, 0, MAX_SEED, t('params.seedRange'), t('params.seedRange'))
  const stepsError = check(steps, 1, 200, t('params.stepsMin'), t('params.stepsMax'))
  const sizeErrors = size.map((v) => (v.trim() === '' ? t('params.sizeMin') : check(v, 64, 8192, t('params.sizeMin'), t('params.sizeMax'))))
  const editSeed = (v: string) => {
    setSeed(v)
    if (v.trim() === '' || v.trim() === '-1') set({ seed: undefined })
    else if (!check(v, 0, MAX_SEED, 'x', 'x')) set({ seed: Number(v) })
  }
  const editSteps = (v: string) => {
    setSteps(v)
    if (!check(v, 1, 200, 'x', 'x')) set({ steps: v.trim() === '' ? undefined : Number(v) })
  }
  const editSize = (i: number, v: string) => {
    const next = size.map((x, j) => (j === i ? v : x))
    setSize(next)
    if (next.every((x) => x.trim() !== '' && !check(x, 64, 8192, 'x', 'x'))) set({ size: [Number(next[0]), Number(next[1])] })
  }
  const toggleSize = (on: boolean) => {
    if (!on) return set({ size: undefined })
    const [cw, ch] = imageSize({ ...kindNode(node.id, 'image')!.data.settings, size: undefined })
    setSize([String(cw), String(ch)])
    set({ size: [cw, ch] })
  }
  return (
    <div className="cr-params">
      <Field label={t('params.seed')} value={seed} placeholder={t('params.random')} error={seedError} onChange={editSeed}>
        <button title={t('params.dice')} onClick={() => editSeed(String(Math.floor(Math.random() * MAX_SEED)))}><IconDice /></button>
      </Field>
      <Field label={t('params.steps')} value={steps} placeholder={t('params.auto')} error={stepsError} onChange={editSteps} />
      <div className="cr-params-row">
        <span>{t('params.size')}</span>
        <label className="cr-lens-switch"><input type="checkbox" aria-label={t('params.size')} checked={!!s.size} onChange={(e) => toggleSize(e.target.checked)} /><span /></label>
      </div>
      {s.size && (
        <div className="cr-params-row">
          <span />
          <div className="cr-params-size">
            <div className={`cr-params-input${sizeErrors[0] ? ' is-error' : ''}`}><em>W</em><input inputMode="numeric" value={size[0]} onChange={(e) => editSize(0, e.target.value)} /></div>
            <i>×</i>
            <div className={`cr-params-input${sizeErrors[1] ? ' is-error' : ''}`}><em>H</em><input inputMode="numeric" value={size[1]} onChange={(e) => editSize(1, e.target.value)} /></div>
          </div>
          {(sizeErrors[0] || sizeErrors[1]) && <small>{sizeErrors[0] || sizeErrors[1]}</small>}
        </div>
      )}
    </div>
  )
}
