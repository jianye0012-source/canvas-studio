import { t } from '../../platform/i18n'
import { useReel } from '../../canvas/store'
import type { Environment, SpaceSettings } from '../model'
import { panoramaTo3d, usePano3d } from '../pano3d'
import { Field, SliderRow, Toggle } from './fields'
import { SplatSection } from './SplatSection'
import '../../styles/d3import.css'

export function SpaceSection({ nodeId, environment, panorama, onChange }: {
  nodeId: string
  environment: Environment
  panorama: string
  onChange: (patch: Partial<Environment>, transient?: boolean) => void
}) {
  const job = usePano3d((s) => s[nodeId])
  const progress = useReel((s) => (job?.promptId ? s.progress[job.promptId] : undefined))
  const running = !!job?.promptId
  const space = environment.space
  const edit = (patch: Partial<SpaceSettings>, transient = false) => space && onChange({ space: { ...space, ...patch } }, transient)
  if (space?.kind === 'splat') return <SplatSection space={space} onChange={edit} onRemove={() => onChange({ space: undefined })} />
  return (
    <div className="d3-section cr-d3i-space">
      <div className="d3-section-title">{t('d3i.space.title')}</div>
      <button className="cr-d3i-space-go" disabled={!panorama || running} onClick={() => void panoramaTo3d(nodeId, panorama)}>
        {running
          ? (
            <>
              <span className="cr-spinner cr-spinner-sm" />
              {progress === undefined ? t('d3i.space.generating') : t('d3i.space.progress', Math.round(progress * 100))}
            </>
          )
          : t('d3i.space.convert')}
      </button>
      {!panorama && <p>{t('d3i.space.missing')}</p>}
      {job?.error && <p className="cr-d3i-space-error">{t('d3i.space.failed', job.error)}</p>}
      {space && (
        <>
          <div className="cr-d3i-space-row">
            <span>{t('d3i.space.mesh')}</span>
            <button className="cr-d3i-small" onClick={() => onChange({ space: undefined })}>{t('d3i.space.remove')}</button>
          </div>
          <Field label={t('d3i.space.rotate')}>
            <SliderRow value={space.rotation.y} min={0} max={360} suffix="°" wide onChange={(y, transient) => edit({ rotation: { ...space.rotation, y } }, transient)} />
          </Field>
          <div className="d3-row-toggle">{t('d3i.space.groundSnap')}<Toggle on={space.groundSnap} onChange={(groundSnap) => edit({ groundSnap })} /></div>
        </>
      )}
    </div>
  )
}
