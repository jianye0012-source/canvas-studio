import { useState } from 'react'

import { t } from '../platform/i18n'
import { Popover } from '../ui/Popover'
import '../styles/d3timeline.css'
import '../styles/director3d.css'
import { AiCameraMove } from './AiCameraMove'
import { AiMotion } from './AiMotion'
import { applyCameraMove, CAMERA_MOVES, type CameraMove } from './cameraMoves'
import { DrawMenu } from './DrawMenu'
import { trailKeys } from './keyTrail'
import { mainCamera, MAX_DURATION } from './model'
import { Field, SliderRow } from './panels/fields'
import { PathPanel, TrailPoint } from './PathPanel'
import { pickPath, pickPathOf } from './picked'
import { scene, useDirector } from './store'
import { sameTime } from './timeline'
import { IconMove } from './timelineIcons'
import { useTimeline } from './timelineState'
import { trackFor } from './trackEdit'
import { PhoneCamera } from './vcam/PhoneCamera'

export const useMotionTab = () => useDirector((s) => s.selected.length === 1)

export function openTab(id: string, tab: string) {
  const pathId = tab === 'motion' ? trackFor(scene().animation, id)?.track.motionPathId : undefined
  if (pathId) pickPath(pathId)
  else if (useDirector.getState().tab === 'motion' && tab !== 'motion') useTimeline.getState().set({ picked: null })
  useDirector.setState({ tab })
}

export function MotionTab({ targetId }: { targetId: string }) {
  const c = useDirector((s) => s.composition)!
  const { commit, notify } = useDirector.getState()
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const [open, setOpen] = useState(false)
  const time = useTimeline((s) => s.time)
  const mainName = t('d3t.mainCamera')
  const isCamera = c.cameras.some((e) => e.id === targetId)
  const isCharacter = c.characters.some((e) => e.id === targetId)
  const ref = trackFor(c.animation, targetId)
  const path = ref?.track.motionPathId ? c.animation.motionPaths.find((p) => p.id === ref.track.motionPathId) : undefined
  const duration = c.animation.duration
  const picked = useTimeline((s) => s.picked)
  const keys = ref && !path && picked?.kind === 'key' && picked.trackId === ref.track.id && picked.prop === 'position' ? trailKeys(ref) : []
  const trailPoint = keys.length >= 2 && picked?.kind === 'key' ? keys.findIndex((k) => sameTime(k.time, picked.time)) : -1

  const camera = c.cameras.find((e) => e.id === targetId)
  const following = !!camera?.followTargetId
  const shot = mainCamera(c)!.id
  const preset = (move: CameraMove, append: boolean) => {
    setOpen(false)
    if (c.cameras.find((e) => e.id === shot)?.followTargetId) return notify(t('d3m.move.followBlocked'))
    const made = applyCameraMove(c, move, append, time, mainName, t('d3t.autoPath.camera'))
    if (!made) return notify(t('d3t.noRoom'))
    const [next, start] = made
    commit(next)
    useTimeline.getState().set({ open: true, playing: false, time: start })
    pickPathOf(shot)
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
          <AiCameraMove disabled={following} />
          <Popover anchor={anchor} open={open} onClose={() => setOpen(false)} placement="bottom" className="d3-menu d3t-move-menu">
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
      {path && ref ? <PathPanel key={path.id} c={c} path={path} track={ref} camera={isCamera} /> : <DrawMenu targetId={targetId} composition={c} commit={commit} />}
      {ref && trailPoint >= 0 && !following && <TrailPoint c={c} track={ref} index={trailPoint} />}
    </div>
  )
}
