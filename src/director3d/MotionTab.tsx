import { useState } from 'react'

import { t } from '../platform/i18n'
import { Popover } from '../ui/Popover'
import '../styles/d3timeline.css'
import '../styles/director3d.css'
import { AiCameraMove } from './AiCameraMove'
import { AiMotion } from './AiMotion'
import { CAMERA_MOVES, FOLLOW_MOVES, type CameraMove } from './cameraMoves'
import { MAX_DURATION, type BezierPoint, type CharacterTrack, type LibraryMotion } from './model'
import { Field, SliderRow, TextField, Toggle, Vec3Field } from './panels/fields'
import { bezierPointsOf } from './paths'
import { useDirector } from './store'
import { IconMove } from './timelineIcons'
import { useTimeline } from './timelineState'
import { addMotionClip, applyCameraMove, detachPath, patchPath, patchTrack, trackFor } from './trackEdit'
import { PhoneCamera } from './vcam/PhoneCamera'

const MOTIONS: LibraryMotion[] = ['walk', 'run', 'wave']
const MODES: NonNullable<BezierPoint['handleMode']>[] = ['vertex', 'symmetric', 'asymmetric']

export function MotionTab({ targetId }: { targetId: string }) {
  const c = useDirector((s) => s.composition)!
  const { commit, notify } = useDirector.getState()
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const [open, setOpen] = useState(false)
  const [bound, setBound] = useState<string | null>(() => useDirector.getState().composition?.characters[0]?.id ?? null)
  const time = useTimeline((s) => s.time)
  const mainName = t('d3t.mainCamera')
  const isCamera = c.cameras.some((e) => e.id === targetId)
  const isCharacter = c.characters.some((e) => e.id === targetId)
  const ref = trackFor(c.animation, targetId)
  const path = ref?.track.motionPathId ? c.animation.motionPaths.find((p) => p.id === ref.track.motionPathId) : undefined
  const duration = c.animation.duration

  const camera = c.cameras.find((e) => e.id === targetId)
  const following = !!camera?.followTargetId
  const preset = (move: CameraMove, append: boolean) => {
    setOpen(false)
    const next = applyCameraMove(c, targetId, move, append, mainName, bound)
    if (!next) return notify(t('d3t.noRoom'))
    commit(next)
    if (FOLLOW_MOVES.includes(move) && !c.characters.some((e) => e.id === bound)) notify(t('d3m.move.fallback'))
    useTimeline.getState().set({ open: true })
  }

  return (
    <div className="d3-props">
      {isCamera && (
        <>
          <PhoneCamera cameraId={targetId} disabled={following} />
          <button
            ref={setAnchor}
            className="d3t-wide"
            disabled={following}
            title={following ? t('d3m.move.followBlocked') : undefined}
            onClick={() => setOpen(!open)}
          >
            <IconMove />{t('d3t.cameraMoves')}
          </button>
          {following && <div className="d3m-hint">{t('d3m.move.followBlocked')}</div>}
          <AiCameraMove cameraId={targetId} disabled={following} />
          <Popover anchor={anchor} open={open} onClose={() => setOpen(false)} placement="bottom" className="d3-menu d3t-move-menu">
            <label className="d3m-bind">
              {t('d3m.move.bind')}
              <select value={bound ?? ''} onChange={(e) => setBound(e.target.value || null)}>
                <option value="">{t('d3m.move.bindNone')}</option>
                {c.characters.map((ch) => <option key={ch.id} value={ch.id}>{ch.label}</option>)}
              </select>
            </label>
            {[false, true].map((append) => (
              <div key={String(append)}>
                <div className="d3t-menu-title">{t(append ? 'd3t.appendMove' : 'd3t.replaceMove')}</div>
                {CAMERA_MOVES.map((m) => <button key={m} className="cr-menu-item" onClick={() => preset(m, append)}><IconMove size={14} /><span>{t(`d3t.move.${m}`)}</span></button>)}
              </div>
            ))}
          </Popover>
        </>
      )}
      <Field label={t('d3t.duration')}>
        <SliderRow
          value={duration}
          min={1}
          max={MAX_DURATION}
          step={0.1}
          digits={1}
          wide
          onChange={(v, transient) => commit({ ...c, animation: { ...c.animation, duration: Math.round(v * 10) / 10 } }, transient)}
        />
      </Field>
      {isCharacter && <AiMotion characterId={targetId} />}
      {isCharacter && (
        <Field label={t('d3t.motions')}>
          <div className="d3t-chips">
            {MOTIONS.map((m) => <button key={m} onClick={() => { commit(addMotionClip(c, targetId, m, Math.min(time, duration - 0.1), mainName)); useTimeline.getState().set({ open: true }) }}>{t(`d3t.motion.${m}`)}</button>)}
            {ref && (ref.track as CharacterTrack).motionClips.length > 0 && <button onClick={() => commit(patchTrack(c, ref, { motionClips: [] }))}>{t('d3t.clearMotions')}</button>}
          </div>
        </Field>
      )}
      {isCharacter && ref && (
        <Field
          label={t('d3t.autoWalk')}
          extra={<Toggle on={(ref.track as CharacterTrack).autoWalk} onChange={(on) => commit(patchTrack(c, ref, { autoWalk: on }))} label={t('d3t.autoWalk')} />}
        >
          {null}
        </Field>
      )}
      {path && ref && (
        <>
          <Field label={t('d3t.pathName')}><TextField value={path.name ?? ''} onChange={(name) => commit(patchPath(c, { ...path, name }))} /></Field>
          <Field label={t('d3t.pathEnabled')} extra={<Toggle on={path.enabled} onChange={(enabled) => commit(patchPath(c, { ...path, enabled }))} label={t('d3t.pathEnabled')} />}>{null}</Field>
          <Field label={t('d3t.anchorType')}>
            <div className="d3t-chips">
              {MODES.map((m) => (
                <button key={m} className={bezierPointsOf(path).every((p) => (p.handleMode ?? 'vertex') === m) ? 'is-on' : ''}
                  onClick={() => commit(patchPath(c, {
                    ...path,
                    bezierPoints: bezierPointsOf(path).map((p) => ({ ...p, handleMode: m, ...(m === 'vertex' ? { in: undefined, out: undefined } : {}) })),
                  }))}>
                  {t(`d3t.anchor.${m}`)}
                </button>
              ))}
            </div>
          </Field>
          <Vec3Field label={t('d3t.pathPosition')} value={path.offset ?? { x: 0, y: 0, z: 0 }} onChange={(offset, transient) => commit(patchPath(c, { ...path, offset }), transient)} />
          {!isCamera && (
            <Field
              label={t('d3t.orientToPath')}
              extra={<Toggle on={path.orientToPath} onChange={(orientToPath) => commit(patchPath(c, { ...path, orientToPath }))} label={t('d3t.orientToPath')} />}
            >
              {null}
            </Field>
          )}
          <div className="d3t-row-btns">
            <button onClick={() => commit(patchPath(c, { ...path, offset: undefined }))}>{t('d3t.resetOffset')}</button>
            <button className="is-danger" onClick={() => commit(detachPath(c, ref))}>{t('d3t.removePath')}</button>
          </div>
        </>
      )}
    </div>
  )
}
