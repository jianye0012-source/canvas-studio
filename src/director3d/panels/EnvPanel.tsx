import { t } from '../../platform/i18n'
import { IconTrash } from '../../ui/icons'
import { connectedPanorama, unlinkPanorama } from '../canvas'
import { setLighting } from '../commands'
import { commit } from '../edit'
import type { Environment } from '../model'
import { scene, useDirector } from '../store'
import { Field, SliderRow, TextField, Toggle, Vec3Field } from './fields'
import { LightingSection } from './LightingSection'
import { SpaceSection } from './SpaceSection'

export function EnvPanel() {
  const { composition, nodeId, labels, snap } = useDirector()
  if (!composition || !nodeId) return null
  const env = composition.environment
  const set = (patch: Partial<Environment>, transient = false) => commit({ ...scene(), environment: { ...scene().environment, ...patch } }, transient)
  const panorama = connectedPanorama(nodeId)
  const hex = (v: string) => (/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v) ? (v.startsWith('#') ? v : `#${v}`) : null)
  return (
    <div className="d3-props d3-env">
      <Field label={t('d3.sceneScale')}>
        <SliderRow value={Math.round(env.sceneScale * 100)} min={10} max={1000} step={10} suffix="%" wide onChange={(v, transient) => set({ sceneScale: v / 100 }, transient)} />
      </Field>
      <Vec3Field label={t('d3.sceneTranslation')} value={env.sceneTranslation} onChange={(sceneTranslation, transient) => set({ sceneTranslation }, transient)} />
      <Vec3Field label={t('d3.sceneRotation')} value={env.sceneRotation} step={1} onChange={(sceneRotation, transient) => set({ sceneRotation }, transient)} />
      <div className="d3-section">
        <div className="d3-section-title">{t('d3.panoramaBackground')}</div>
        <Field label={t('d3.connectedPanorama')}>
          {panorama ? (
            <div className="d3-pano-card">
              <img src={panorama.url} />
              <button title={t('d3.unlinkPanorama')} onClick={() => unlinkPanorama(nodeId)}><IconTrash size={14} /></button>
            </div>
          ) : <div className="d3-pano-hint">{t('d3.connectPanoramaHint')}</div>}
        </Field>
        <Field label={t('d3.skyColor')}>
          <div className="d3-color">
            <input
              type="color"
              value={env.skyColor.length === 7 ? env.skyColor : '#060608'}
              onChange={(e) => set({ skyColor: e.target.value }, true)}
              onBlur={(e) => set({ skyColor: e.target.value })}
            />
            <TextField value={env.skyColor.toUpperCase()} onChange={(v) => { const c = hex(v); if (c) set({ skyColor: c }) }} />
          </div>
        </Field>
      </div>
      <div className="d3-section">
        <div className="d3-section-title">{t('d3.panoramaSphere')}</div>
        <Field label={t('d3.horizontalRotation')}>
          <SliderRow value={env.panoramaRotationY} min={0} max={360} suffix="°" wide onChange={(v, transient) => set({ panoramaRotationY: v }, transient)} />
        </Field>
        <Field label={t('d3.sphereRadius')}>
          <SliderRow value={env.panoramaRadius} min={10} max={500} step={10} wide onChange={(v, transient) => set({ panoramaRadius: v }, transient)} />
        </Field>
      </div>
      <LightingSection value={env.lighting} onChange={setLighting} />
      <SpaceSection nodeId={nodeId} environment={env} panorama={panorama?.url || env.panoramaUrl} onChange={set} />
      <div className="d3-row-toggle">{t('d3.characterLabels')}<Toggle on={labels} onChange={(on) => useDirector.setState({ labels: on })} /></div>
      <div className="d3-row-toggle">{t('d3.gridSnap')}<Toggle on={snap} onChange={(on) => useDirector.setState({ snap: on })} /></div>
      <div className="d3-section">
        <div className="d3-row-toggle is-title">{t('d3.ground')}<Toggle on={env.groundVisible} onChange={(groundVisible) => set({ groundVisible })} /></div>
        {env.groundVisible && (
          <>
            <Field label={t('d3.opacity')}>
              <SliderRow value={env.groundOpacity} min={0} max={1} step={0.05} digits={2} wide onChange={(v, transient) => set({ groundOpacity: v }, transient)} />
            </Field>
            <Field label={t('d3.height')}>
              <SliderRow value={env.groundHeight} min={-2} max={2} step={0.05} digits={2} wide onChange={(v, transient) => set({ groundHeight: v }, transient)} />
            </Field>
          </>
        )}
      </div>
    </div>
  )
}
