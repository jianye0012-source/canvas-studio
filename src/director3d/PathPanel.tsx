import { useEffect, useRef, useState } from 'react'

import { t } from '../platform/i18n'
import type { BezierPoint, Composition, MotionPath, Vec3 } from './model'
import { Field, SliderRow, TextField, Toggle, Vec3Field } from './panels/fields'
import { detachPath, patchPath, pathFromKeys } from './pathBind'
import { moveAnchor } from './pathKeys'
import { bezierPointsOf, setAnchorMode } from './paths'
import { movePath, pathCenter, pathHeading, scalePath, turnPath } from './pathTransform'
import { pickPath } from './picked'
import { useDirector } from './store'
import { useTimeline } from './timelineState'
import type { TrackRef } from './trackEdit'

const MODES: NonNullable<BezierPoint['handleMode']>[] = ['vertex', 'symmetric', 'asymmetric']
const ONE = { x: 1, y: 1, z: 1 }
const add = (a: Vec3, b: Vec3, k = 1) => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k })
const r2 = (v: Vec3) => ({ x: Math.round(v.x * 100) / 100, y: Math.round(v.y * 100) / 100, z: Math.round(v.z * 100) / 100 })

export function TrailPoint({ c, track, index }: { c: Composition; track: TrackRef; index: number }) {
  const toPath = (mode: NonNullable<BezierPoint['handleMode']>) => {
    const made = pathFromKeys(c, track.track.targetId, t(`d3t.autoPath.${track.kind}`))
    const path = made.animation.motionPaths.at(-1)!
    useDirector.getState().commit(patchPath(made, { ...path, bezierPoints: setAnchorMode(bezierPointsOf(path), index, mode) }))
    pickPath(path.id, index)
  }
  return (
    <Field label={t('d3t.pointAnchorType', index + 1)}>
      <div className="d3t-chips">
        {MODES.map((m) => <button key={m} className={m === 'vertex' ? 'is-on' : ''} onClick={() => toPath(m)}>{t(`d3t.anchor.${m}`)}</button>)}
      </div>
    </Field>
  )
}

export function PathPanel({ c, path, track, camera }: { c: Composition; path: MotionPath; track: TrackRef; camera: boolean }) {
  const { commit } = useDirector.getState()
  const picked = useTimeline((s) => s.picked)
  const points = bezierPointsOf(path)
  const mine = picked && picked.kind !== 'key' && picked.pathId === path.id ? picked : null
  const point = mine?.kind === 'point' && mine.index < points.length ? mine.index : null
  const offset = path.offset ?? { x: 0, y: 0, z: 0 }
  const [turn, setTurn] = useState<Vec3>(() => ({ x: 0, y: pathHeading(path), z: 0 }))
  const [scale, setScale] = useState<Vec3>(ONE)
  const [uniform, setUniform] = useState(1)
  const scaling = useRef<{ path: MotionPath; scale: Vec3 } | null>(null)
  const turning = useRef<{ path: MotionPath; turn: Vec3 } | null>(null)
  const section = useRef<HTMLDivElement>(null)
  const save = (next: MotionPath, transient = false) => commit(patchPath(c, next), transient)

  useEffect(() => {
    if (mine) section.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [mine])

  const rescale = (from: Vec3, to: Vec3, transient: boolean) => {
    const base = (scaling.current ??= { path, scale: from })
    save(scalePath(base.path, { x: to.x / base.scale.x, y: to.y / base.scale.y, z: to.z / base.scale.z }), transient)
    if (!transient) scaling.current = null
  }
  const span = Math.max(0.1, c.animation.duration - path.start)

  return (
    <div ref={section} className="d3t-path">
      {mine && <div className="d3-hint">{point === null ? t('d3t.pickedPath') : t('d3t.pickedPoint', point + 1)}</div>}
      <Field label={t('d3t.pathName')}><TextField value={path.name ?? ''} onChange={(name) => save({ ...path, name })} /></Field>
      <Field label={t('d3t.pathEnabled')} extra={<Toggle on={path.enabled} onChange={(enabled) => save({ ...path, enabled })} label={t('d3t.pathEnabled')} />}>{null}</Field>
      <Field label={point === null ? t('d3t.anchorType') : t('d3t.pointAnchorType', point + 1)}>
        <div className="d3t-chips">
          {MODES.map((m) => (
            <button key={m} className={(point === null ? points : [points[point]]).every((p) => (p.handleMode ?? 'vertex') === m) ? 'is-on' : ''}
              onClick={() => save({ ...path, bezierPoints: point === null ? points.reduce((acc, _, i) => setAnchorMode(acc, i, m), points) : setAnchorMode(points, point, m) })}>
              {t(`d3t.anchor.${m}`)}
            </button>
          ))}
        </div>
      </Field>
      {point !== null && (
        <Vec3Field label={t('d3t.pointPosition', point + 1)} value={add(points[point].anchor, offset)}
          onChange={(v, transient) => save({ ...path, bezierPoints: moveAnchor(points, point, add(v, offset, -1)) }, transient)} />
      )}
      <Field label={t('d3t.pathDuration')}>
        <SliderRow value={Math.min(span, Math.max(0.1, path.end - path.start))} min={0.1} max={span} step={0.1} digits={1} wide
          onChange={(v, transient) => save({ ...path, end: Math.round((path.start + v) * 1000) / 1000 }, transient)} />
      </Field>
      <Vec3Field label={t('d3t.pathPosition')} value={add(pathCenter(path), offset)}
        onChange={(v, transient) => save(movePath(path, add(v, add(pathCenter(path), offset), -1)), transient)} />
      <Vec3Field label={t('d3t.pathRotation')} value={turn} step={1} digits={1}
        onChange={(v, transient) => {
          const base = (turning.current ??= { path, turn })
          setTurn(v)
          save(turnPath(base.path, add(v, base.turn, -1)), transient)
          if (!transient) turning.current = null
        }} />
      <Vec3Field label={t('d3t.pathScale')} value={scale} step={0.05}
        onChange={(v, transient) => { const to = r2({ x: Math.max(0.01, v.x), y: Math.max(0.01, v.y), z: Math.max(0.01, v.z) }); setScale(to); rescale(scale, to, transient) }} />
      <Field label={t('d3t.pathUniformScale')}>
        <SliderRow value={uniform} min={0.1} max={10} step={0.05} digits={2} wide
          onChange={(v, transient) => { setUniform(v); rescale({ x: uniform, y: uniform, z: uniform }, { x: v, y: v, z: v }, transient) }} />
      </Field>
      {!camera && (
        <Field label={t('d3t.orientToPath')} extra={<Toggle on={path.orientToPath} onChange={(orientToPath) => save({ ...path, orientToPath })} label={t('d3t.orientToPath')} />}>
          {null}
        </Field>
      )}
      <div className="d3t-row-btns">
        <button className="is-danger" onClick={() => commit(detachPath(c, track))}>{t('d3t.removePath')}</button>
      </div>
    </div>
  )
}
