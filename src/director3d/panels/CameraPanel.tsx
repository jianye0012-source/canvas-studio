import { useEffect, useRef } from 'react'

import { t } from '../../platform/i18n'
import { IconShot } from '../../ui/icons'
import { cameraPose, NO_TARGET, rotationOf } from '../cameraPose'
import { frameCamera, setLens } from '../commands'
import { followWith, patchEntity, setFollowMode } from '../edit'
import { IconFullscreen } from '../icons'
import { fovToFocal, LENSES, nearestLens } from '../lens'
import { vec, type Camera, type EntityRef } from '../model'
import { MotionTab, openTab, useMotionTab } from '../MotionTab'
import { captureShot } from '../shots'
import { useDirector } from '../store'
import { Field, Select, SliderRow, Tabs, TextField, Vec3Field } from './fields'
import { KeyButton, useShown } from './KeyButton'
import { CameraShots, ShotsTab } from './ShotsTab'
import '../../styles/director3d.css'

const PREVIEW_MS = 200
/** The original's preview is always 16:9 and spans the camera's angle itself, whatever the scene's ratio. */
const PREVIEW_ASPECT = 16 / 9

function Preview({ camera }: { camera: Camera }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const engine = useDirector((s) => s.engine)
  useEffect(() => {
    if (!engine) return
    const timer = setInterval(() => {
      const el = canvas.current
      const g = el?.getContext('2d')
      if (!el || !g || !el.clientWidth) return
      const w = el.clientWidth * 2
      const h = Math.round(w / PREVIEW_ASPECT)
      if (el.width !== w || el.height !== h) Object.assign(el, { width: w, height: h })
      g.drawImage(engine.shots.render(camera.id, w, h), 0, 0, w, h)
    }, PREVIEW_MS)
    return () => clearInterval(timer)
  }, [engine, camera.id])
  return (
    <div className="d3-cam-preview">
      <canvas ref={canvas} style={{ aspectRatio: PREVIEW_ASPECT }} />
      <span className="d3-fov-badge">FOV {camera.fov.toFixed(0)}°</span>
      <button title={t('d3.switchToCamera')} onClick={() => useDirector.setState({ view: 'camera', activeCamera: camera.id })}><IconFullscreen /></button>
    </div>
  )
}

function Attrs({ camera: base }: { camera: Camera }) {
  const c = useShown()
  const camera = c.cameras.find((e) => e.id === base.id) ?? base
  const ref: EntityRef = { kind: 'camera', id: camera.id }
  const set = (patch: Partial<Camera>, transient = false) => patchEntity<Camera>(ref, patch, transient)
  // the original offers people, empty objects and groups to look at or follow, in that order
  const targets = [...c.characters, ...c.emptyObjects, ...c.characterGroups].map((e) => ({ value: e.id, label: e.label }))
  const follows = [{ value: '', label: t('d3.noFollow') }, ...targets]
  return (
    <div className="d3-props">
      <Preview camera={camera} />
      <Field label={t('d3.name')}><TextField value={camera.label} onChange={(label) => set({ label })} /></Field>
      <Field label={t('d3.switchCamera')}>
        <Select value={camera.id} options={c.cameras.map((e) => ({ value: e.id, label: e.label }))} onChange={(id) => useDirector.getState().select([id])} />
      </Field>
      {camera.followTargetId ? (
        <Vec3Field label={t('d3.followOffset')} value={camera.followOffset ?? vec()} onChange={(followOffset, transient) => set({ followOffset }, transient)}
          keyButton={<KeyButton id={camera.id} prop="position" />} />
      ) : (
        <Vec3Field label={t('d3.position')} value={camera.position} onChange={(position, transient) => set({ position }, transient)} keyButton={<KeyButton id={camera.id} prop="position" />} />
      )}
      <Field label={t('d3.followTarget')}><Select value={camera.followTargetId ?? ''} options={follows} onChange={(id) => followWith(camera.id, id)} /></Field>
      {camera.followTargetId && (
        <Field label={t('d3.followMode')}>
          <Select
            value={camera.followViewMode ?? 'thirdPerson'}
            options={[{ value: 'thirdPerson', label: t('d3.thirdPerson') }, { value: 'firstPerson', label: t('d3.firstPerson') }]}
            onChange={(mode) => setFollowMode(camera.id, mode)}
          />
        </Field>
      )}
      <Vec3Field
        label={t('d3.rotation')}
        value={camera.lookAtTarget === NO_TARGET && !camera.cameraQuaternion ? camera.cameraRotation : rotationOf(cameraPose(c, camera).quaternion)}
        step={1}
        onChange={(cameraRotation, transient) => set({ cameraRotation, cameraQuaternion: undefined, lookAtTarget: NO_TARGET }, transient)}
        keyButton={<KeyButton id={camera.id} prop="lookAt" />}
      />
      <Field label={t('d3.lookAtTarget')}>
        <Select
          value={camera.lookAtTarget}
          options={[{ value: '', label: t('d3.manualPoint') }, { value: NO_TARGET, label: t('d3.manualRotation') }, ...targets]}
          onChange={(lookAtTarget) => set({ lookAtTarget, cameraQuaternion: undefined, ...(lookAtTarget === NO_TARGET && { cameraRotation: rotationOf(cameraPose(c, camera).quaternion) }) })}
        />
      </Field>
      {camera.lookAtTarget === '' && <Vec3Field label={t('d3.lookAtPoint')} value={camera.lookAt} onChange={(lookAt, transient) => set({ lookAt }, transient)} />}
      <Field label={<>{t('d3.fov')}<span className="d3-help" title={t('d3.fovHint')}>?</span></>}>
        <SliderRow value={camera.fov} min={15} max={90} step={1} wide onChange={(fov, transient) => set({ fov }, transient)} keyButton={<KeyButton id={camera.id} prop="fov" />} />
      </Field>
      <Field label={t('d3.focalLength', Math.round(fovToFocal(camera.fov)))}>
        <div className="d3-lens-chips">
          {LENSES.map((mm) => <button key={mm} className={nearestLens(camera.fov) === mm ? 'is-on' : ''} onClick={() => setLens(camera.id, mm)}>{mm}</button>)}
        </div>
      </Field>
      <button className="d3-wide-btn" title={t('d3.applyViewHint')} onClick={() => frameCamera(camera.id)}>{t('d3.applyView')}<kbd>C</kbd></button>
      <div className="d3-section-title">{t('d3.cameraShot')}</div>
      <button className="d3-wide-btn" onClick={() => void captureShot(camera.id)}><IconShot size={16} />{t('d3.captureCamera')}</button>
      <CameraShots camera={camera} />
    </div>
  )
}

export function CameraPanel({ id }: { id: string }) {
  const camera = useDirector((s) => s.composition?.cameras.find((e) => e.id === id))
  const tab = useDirector((s) => s.tab)
  const motion = useMotionTab()
  if (!camera) return null
  return (
    <>
      <Tabs
        value={tab === 'shots' || (tab === 'motion' && motion) ? tab : 'attrs'}
        tabs={[{ id: 'attrs', label: t('d3.tabAttrs') }, ...(motion ? [{ id: 'motion', label: t('d3t.tabMotion') }] : []), { id: 'shots', label: t('d3.tabShots') }]}
        onChange={(v) => openTab(camera.id, v)}
      />
      {tab === 'shots' ? <ShotsTab /> : tab === 'motion' && motion ? <MotionTab targetId={camera.id} /> : <Attrs camera={camera} />}
    </>
  )
}
