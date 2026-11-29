import { useEffect, useState } from 'react'

import { t } from '../../platform/i18n'
import { useTasks } from '../../platform/gateway/tasks'
import type { Environment, SpaceSettings } from '../model'
import { depthModels, panoramaTo3d, usePano3d, type DepthModel } from '../pano3d'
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
  const task = useTasks((s) => (job?.taskId ? s[job.taskId] : undefined))
  const progress = task?.status === 'running' && task.progress > 0 ? task.progress : undefined
  const running = !!job?.taskId
  const [models, setModels] = useState<DepthModel[]>([])
  const [model, setModel] = useState('')
  useEffect(() => { void depthModels().then((r) => { setModels(r.models); setModel(r.preferred) }).catch(() => {}) }, [])
  const space = environment.space
  const edit = (patch: Partial<SpaceSettings>, transient = false) => space && onChange({ space: { ...space, ...patch } }, transient)
  if (space?.kind === 'splat') return <SplatSection space={space} onChange={edit} onRemove={() => onChange({ space: undefined })} />
  return (
    <div className="d3-section cr-d3i-space">
      <div className="d3-section-title">{t('d3i.space.title')}</div>
      {models.length > 0 && (
        <Field label={t('d3i.space.depth')}>
          <select className="cr-d3i-space-model" value={model} disabled={running} onChange={(e) => setModel(e.target.value)}>
            <option value="">{t('d3i.space.builtin')}</option>
            {models.map((m) => <option key={m.ref} value={m.ref}>{m.label}</option>)}
          </select>
        </Field>
      )}
      <button className="cr-d3i-space-go" disabled={!panorama || running} onClick={() => void panoramaTo3d(nodeId, panorama, model)}>
        {running
          ? (
            <>
              <span className="cr-spinner cr-spinner-sm" />
              {progress === undefined ? t('d3i.space.generating') : t('d3i.space.progress', Math.round(progress * 100))}
            </>
          )
          : t('d3i.space.convert')}
      </button>
      {!panorama ? <p>{t('d3i.space.missing')}</p> : !space && !running && <p className="cr-d3i-space-hint">{t('d3i.space.hint')}</p>}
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
