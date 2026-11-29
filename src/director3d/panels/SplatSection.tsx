import { useState } from 'react'

import { t } from '../../platform/i18n'
import { useSplat } from '../../three/splat'
import type { SpaceSettings } from '../model'
import { useDirector } from '../store'
import { Field, Toggle, Vec3Field } from './fields'
import '../../styles/director3d.css'

const QUALITY: SpaceSettings['shDegree'][] = [0, 1, 2]
const QUALITY_KEY = ['d3m.splat.fast', 'd3m.splat.standard', 'd3m.splat.high']

export function SplatSection({ space, onChange, onRemove }: { space: SpaceSettings; onChange: (patch: Partial<SpaceSettings>, transient?: boolean) => void; onRemove: () => void }) {
  const { loading, failed, ground } = useSplat()
  const engine = useDirector((s) => s.engine)
  const [debug, setDebug] = useState(false)
  const toggleDebug = (on: boolean) => {
    setDebug(on)
    engine?.splat.showGround(on)
  }
  return (
    <div className="d3-section">
      <div className="d3-section-title">{t('d3m.splat.title')}</div>
      <div className="cr-d3i-space-row">
        <span title={space.name}>{loading ? t('d3m.splat.loading') : failed ? t('d3m.splat.failed') : space.name}</span>
        <button className="cr-d3i-small" onClick={onRemove}>{t('d3m.splat.remove')}</button>
      </div>
      <div className="cr-d3i-space-row">
        <span className={`d3m-ground is-${ground}`}>{t(`d3m.ground.${ground}`)}</span>
        <button className="cr-d3i-small" disabled={ground === 'building' || loading} onClick={() => engine?.splat.rebuild()}>{t('d3m.ground.redetect')}</button>
      </div>
      <Field label={t('d3m.splat.quality')}>
        <div className="d3t-chips">
          {QUALITY.map((q) => <button key={q} className={space.shDegree === q ? 'is-on' : ''} onClick={() => onChange({ shDegree: q })}>{t(QUALITY_KEY[q])}</button>)}
        </div>
      </Field>
      <Vec3Field label={t('d3m.splat.translation')} value={space.position} onChange={(position, transient) => onChange({ position }, transient)} />
      <Vec3Field label={t('d3m.splat.rotation')} value={space.rotation} step={1} onChange={(rotation, transient) => onChange({ rotation }, transient)} />
      <Vec3Field label={t('d3m.splat.scale')} value={space.scale} step={0.05} onChange={(scale, transient) => onChange({ scale }, transient)} />
      <div className="d3-row-toggle">{t('d3m.splat.groundSnap')}<Toggle on={space.groundSnap} onChange={(groundSnap) => onChange({ groundSnap })} /></div>
      <div className="d3-row-toggle">{t('d3m.splat.debug')}<Toggle on={debug} onChange={toggleDebug} /></div>
    </div>
  )
}
