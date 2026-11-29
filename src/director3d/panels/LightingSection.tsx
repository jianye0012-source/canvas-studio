import { t } from '../../platform/i18n'
import { DEFAULT_LIGHTING } from '../lighting'
import type { Lighting } from '../model'
import { Field, SliderRow } from './fields'

export function LightingSection({ value, onChange }: { value?: Lighting; onChange: (l: Lighting, transient: boolean) => void }) {
  const l = value ?? DEFAULT_LIGHTING
  const set = (patch: Partial<Lighting>, transient = false) => onChange({ ...l, ...patch }, transient)
  return (
    <div className="d3-section">
      <div className="d3-section-title">
        {t('d3.lighting')}
        <button className="d3-link" onClick={() => onChange(DEFAULT_LIGHTING, false)}>{t('d3.reset')}</button>
      </div>
      <Field label={t('d3.keyLight')}>
        <SliderRow value={l.key} min={0} max={4} step={0.05} digits={2} wide onChange={(key, tr) => set({ key }, tr)} />
      </Field>
      <Field label={t('d3.keyColor')}>
        <div className="d3-color">
          <input type="color" value={l.keyColor} onChange={(e) => set({ keyColor: e.target.value }, true)} onBlur={(e) => set({ keyColor: e.target.value })} />
          <input className="d3-text" readOnly value={l.keyColor.toUpperCase()} />
        </div>
      </Field>
      <Field label={t('d3.keyAzimuth')}>
        <SliderRow value={l.keyAzimuth} min={0} max={360} suffix="°" wide onChange={(keyAzimuth, tr) => set({ keyAzimuth }, tr)} />
      </Field>
      <Field label={t('d3.keyElevation')}>
        <SliderRow value={l.keyElevation} min={5} max={90} suffix="°" wide onChange={(keyElevation, tr) => set({ keyElevation }, tr)} />
      </Field>
      <Field label={t('d3.fillLight')}>
        <SliderRow value={l.fill} min={0} max={3} step={0.05} digits={2} wide onChange={(fill, tr) => set({ fill }, tr)} />
      </Field>
      <Field label={t('d3.ambientLight')}>
        <SliderRow value={l.ambient} min={0} max={2} step={0.05} digits={2} wide onChange={(ambient, tr) => set({ ambient }, tr)} />
      </Field>
    </div>
  )
}
