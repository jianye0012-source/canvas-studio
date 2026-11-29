import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../../platform/i18n'
import { IconClose, IconImage, IconShot, IconTrash, IconVideo } from '../../ui/icons'
import { cameraPose, NO_TARGET, rotationOf } from '../cameraPose'
import { frameCamera, setLens, shotToGeneration } from '../commands'
import { captureShot, commit, patchEntity, sendShots } from '../edit'
import { IconFullscreen, IconSend } from '../icons'
import { fovToFocal, LENSES, nearestLens } from '../lens'
import { updateEntity } from '../ops'
import type { Camera, EntityRef, Screenshot } from '../model'
import { MotionTab } from '../MotionTab'
import { PreciseToggle } from '../precise'
import { scene, useDirector } from '../store'
import { Field, Select, SliderRow, Tabs, TextField, Vec3Field } from './fields'
import '../../styles/director3d.css'

const PREVIEW_MS = 200

function Preview({ camera }: { camera: Camera }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const engine = useDirector((s) => s.engine)
  const aspect = useDirector((s) => s.composition?.aspectRatio) ?? 16 / 9
  useEffect(() => {
    if (!engine) return
    const timer = setInterval(() => {
      const el = canvas.current
      const g = el?.getContext('2d')
      if (!el || !g || !el.clientWidth) return
      const w = el.clientWidth * 2
      const h = Math.round(w / aspect)
      if (el.width !== w || el.height !== h) Object.assign(el, { width: w, height: h })
      g.drawImage(engine.renderCamera(camera.id, w, h), 0, 0, w, h)
    }, PREVIEW_MS)
    return () => clearInterval(timer)
  }, [engine, camera.id, aspect])
  return (
    <div className="d3-cam-preview">
      <canvas ref={canvas} style={{ aspectRatio: aspect }} />
      <span className="d3-fov-badge">FOV {camera.fov.toFixed(0)}°</span>
      <button title={t('d3.switchToCamera')} onClick={() => useDirector.setState({ view: 'camera', activeCamera: camera.id })}><IconFullscreen /></button>
    </div>
  )
}

function Attrs({ camera }: { camera: Camera }) {
  const c = useDirector((s) => s.composition)!
  const ref: EntityRef = { kind: 'camera', id: camera.id }
  const set = (patch: Partial<Camera>, transient = false) => patchEntity<Camera>(ref, patch, transient)
  const targets = [
    ...c.characters.map((e) => ({ value: e.id, label: e.label })),
    ...c.characterGroups.map((e) => ({ value: e.id, label: e.label })),
    ...c.props.map((e) => ({ value: e.id, label: e.label })),
    ...c.emptyObjects.map((e) => ({ value: e.id, label: e.label })),
  ]
  const follows = [{ value: '', label: t('d3.noFollow') }, ...c.characters.map((e) => ({ value: e.id, label: e.label })), ...c.emptyObjects.map((e) => ({ value: e.id, label: e.label }))]
  const follow = (id: string) => {
    if (!id) return set({ followTargetId: undefined })
    const anchor = [...c.characters, ...c.emptyObjects].find((e) => e.id === id)!.position
    set({
      followTargetId: id,
      followViewMode: camera.followViewMode ?? 'thirdPerson',
      followOffset: { x: camera.position.x - anchor.x, y: camera.position.y - anchor.y, z: camera.position.z - anchor.z },
    })
  }
  return (
    <div className="d3-props">
      <Preview camera={camera} />
      <Field label={t('d3.name')}><TextField value={camera.label} onChange={(label) => set({ label })} /></Field>
      <Field label={t('d3.switchCamera')}>
        <Select value={camera.id} options={c.cameras.map((e) => ({ value: e.id, label: e.label }))} onChange={(id) => useDirector.getState().select([id])} />
      </Field>
      {!camera.followTargetId && <Vec3Field label={t('d3.position')} value={camera.position} onChange={(position, transient) => set({ position }, transient)} />}
      <Field label={t('d3.followTarget')}><Select value={camera.followTargetId ?? ''} options={follows} onChange={follow} /></Field>
      {camera.followTargetId && (
        <>
          <Field label={t('d3.followMode')}>
            <Select
              value={camera.followViewMode ?? 'thirdPerson'}
              options={[{ value: 'thirdPerson', label: t('d3.thirdPerson') }, { value: 'firstPerson', label: t('d3.firstPerson') }]}
              onChange={(followViewMode) => set({ followViewMode })}
            />
          </Field>
          {camera.followViewMode !== 'firstPerson' && (
            <Vec3Field
              label={t('d3.followOffset')}
              value={camera.followOffset ?? { x: 0, y: 1.5, z: 4 }}
              onChange={(followOffset, transient) => set({ followOffset }, transient)}
            />
          )}
        </>
      )}
      <Vec3Field
        label={t('d3.rotation')}
        value={camera.lookAtTarget === NO_TARGET && !camera.cameraQuaternion ? camera.cameraRotation : rotationOf(cameraPose(c, camera).quaternion)}
        step={1}
        onChange={(cameraRotation, transient) => set({ cameraRotation, cameraQuaternion: undefined, lookAtTarget: NO_TARGET }, transient)}
      />
      <Field label={t('d3.lookAtTarget')}>
        <Select
          value={camera.lookAtTarget}
          options={[{ value: '', label: t('d3.manualPoint') }, { value: NO_TARGET, label: t('d3.manualRotation') }, ...targets]}
          onChange={(lookAtTarget) => set({ lookAtTarget, cameraQuaternion: undefined })}
        />
      </Field>
      {camera.lookAtTarget === '' && <Vec3Field label={t('d3.lookAtPoint')} value={camera.lookAt} onChange={(lookAt, transient) => set({ lookAt }, transient)} />}
      <Field label={<>{t('d3.fov')}<span className="d3-help" title={t('d3.fovHint')}>?</span></>}>
        <SliderRow value={camera.fov} min={10} max={120} step={0.5} digits={1} wide onChange={(fov, transient) => set({ fov }, transient)} />
      </Field>
      <Field label={t('d3.focalLength', Math.round(fovToFocal(camera.fov)))}>
        <div className="d3-lens-chips">
          {LENSES.map((mm) => <button key={mm} className={nearestLens(camera.fov) === mm ? 'is-on' : ''} onClick={() => setLens(camera.id, mm)}>{mm}</button>)}
        </div>
      </Field>
      <button className="d3-wide-btn" title={t('d3.applyViewHint')} onClick={() => frameCamera(camera.id)}>{t('d3.applyView')}<kbd>C</kbd></button>
      <div className="d3-section-title">{t('d3.cameraShot')}</div>
      <button className="d3-wide-btn" onClick={() => void captureShot(camera.id)}><IconShot size={16} />{t('d3.captureCamera')}</button>
    </div>
  )
}

function ShotPreview({ title, url, onClose }: { title: string; url: string; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [fullscreen, setFullscreen] = useState(false)
  useEffect(() => {
    const el = box.current!
    const change = () => setFullscreen(document.fullscreenElement === el)
    el.addEventListener('fullscreenchange', change)
    return () => el.removeEventListener('fullscreenchange', change)
  }, [])
  const toggle = () => (fullscreen ? document.exitFullscreen() : box.current!.requestFullscreen())
  return createPortal(
    <div className="d3m-preview-mask" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div ref={box} className="d3m-preview" onClick={(e) => e.stopPropagation()}>
        <header>
          <b>{title}</b>
          <button onClick={() => void toggle()} title={t(fullscreen ? 'd3m.shot.exitFullscreen' : 'd3m.shot.fullscreen')}><IconFullscreen /></button>
          <button onClick={onClose} aria-label={t('d3m.shot.close')}><IconClose size={16} /></button>
        </header>
        <div className="d3m-preview-body"><img src={url} alt={title} /></div>
      </div>
    </div>,
    document.body,
  )
}

function Shots({ camera }: { camera: Camera }) {
  const [full, setFull] = useState<Screenshot | null>(null)
  const remove = (ids: string[]) => commit(updateEntity<Camera>(scene(), { kind: 'camera', id: camera.id }, { screenshots: camera.screenshots.filter((s) => !ids.includes(s.id)) }))
  const name = (s: Screenshot) => t('d3.shotName', camera.label, s.label.replace(/^\D+/, ''))
  const generate = (s: Screenshot, video: boolean) => void shotToGeneration(camera.id, s.id, video ? 'video' : 'image')
  return (
    <div className="d3-shots">
      <div className="d3-section-title">{t('d3.cameraShots', camera.label)}<PreciseToggle /></div>
      {!camera.screenshots.length && <div className="d3-empty-hint">{t('d3.noShots')}</div>}
      <div className="d3-shot-grid">
        {camera.screenshots.map((s) => (
          <figure key={s.id} className="d3-shot">
            <img src={s.imageUrl} onClick={() => setFull(s)} />
            <div className="d3-shot-acts">
              <button title={t('d3.sendToCanvas')} aria-label={t('d3.sendShot', name(s))} onClick={() => sendShots(camera.id, [s])}><IconSend /></button>
              <button title={t('d3g.toImage')} aria-label={t('d3g.toImage')} onClick={() => generate(s, false)}><IconImage size={14} /></button>
              <button title={t('d3g.toVideo')} aria-label={t('d3g.toVideo')} onClick={() => generate(s, true)}><IconVideo size={14} /></button>
              <button title={t('d3.delete')} onClick={() => remove([s.id])}><IconTrash size={14} /></button>
              <button title={t('d3m.shot.fullscreen')} aria-label={t('d3m.shot.fullscreenView', name(s))} onClick={() => setFull(s)}><IconFullscreen /></button>
            </div>
            <figcaption>{name(s)}</figcaption>
          </figure>
        ))}
      </div>
      {camera.screenshots.length > 0 && (
        <footer className="d3-shot-foot">
          <button onClick={() => { if (confirm(t('d3.clearShotsConfirm'))) remove(camera.screenshots.map((s) => s.id)) }}>{t('d3.clearShots')}</button>
          <button className="d3-primary" onClick={() => sendShots(camera.id, camera.screenshots)}>{t('d3.sendToCanvas')}</button>
        </footer>
      )}
      {full && <ShotPreview title={name(full)} url={full.imageUrl} onClose={() => setFull(null)} />}
    </div>
  )
}

export function CameraPanel({ id }: { id: string }) {
  const camera = useDirector((s) => s.composition?.cameras.find((e) => e.id === id))
  const tab = useDirector((s) => s.tab)
  if (!camera) return null
  return (
    <>
      <Tabs
        value={tab === 'shots' || tab === 'motion' ? tab : 'attrs'}
        tabs={[{ id: 'attrs', label: t('d3.tabAttrs') }, { id: 'motion', label: t('d3t.tabMotion') }, { id: 'shots', label: t('d3.tabShots') }]}
        onChange={(v) => useDirector.setState({ tab: v })}
      />
      {tab === 'shots' ? <Shots camera={camera} /> : tab === 'motion' ? <MotionTab targetId={camera.id} /> : <Attrs camera={camera} />}
    </>
  )
}
