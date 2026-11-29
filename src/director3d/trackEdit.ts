import { cameraMove, type CameraMove, type Subject } from './cameraMoves'
import {
  MAIN_CAMERA_ID, MAIN_CAMERA_TRACK_ID, newId,
  type CameraTrack, type CharacterTrack, type Composition, type EntityKind, type MotionClip, type MotionPath, type PropTrack,
  type SpeedCurve, type SceneTimeline, type TrackBase, type TrackProperty, type Vec3,
} from './model'
import { bezierPointsOf, makePath, shapePoints, type PathShape } from './paths'
import { activeCameraTrack, newCameraTrack, newCharacterTrack, newPropTrack, sameTime, sampleComposition, upsertKey } from './timeline'

type TrackKind = 'character' | 'prop' | 'group' | 'camera'
export interface TrackRef { kind: TrackKind; track: TrackBase }

const LISTS = { character: 'characterTracks', prop: 'propTracks', group: 'groupTracks', camera: 'cameraTracks' } as const

export function tracksOf(tl: SceneTimeline): TrackRef[] {
  return [
    ...tl.characterTracks.map((track) => ({ kind: 'character' as const, track })),
    ...tl.propTracks.map((track) => ({ kind: 'prop' as const, track })),
    ...tl.groupTracks.map((track) => ({ kind: 'group' as const, track })),
    ...tl.cameraTracks.map((track) => ({ kind: 'camera' as const, track })),
  ]
}

export const trackFor = (tl: SceneTimeline, targetId: string) => tracksOf(tl).find((r) => r.track.targetId === targetId)

function withTimeline(c: Composition, patch: Partial<SceneTimeline>): Composition {
  return { ...c, animation: { ...c.animation, ...patch } }
}

function replaceTrack<T extends { id: string }>(c: Composition, kind: TrackKind, track: T): Composition {
  const key = LISTS[kind]
  const list = c.animation[key] as { id: string }[]
  const next = list.some((tr) => tr.id === track.id) ? list.map((tr) => (tr.id === track.id ? track : tr)) : [...list, track]
  return withTimeline(c, { [key]: next })
}

function trackKind(c: Composition, targetId: string): TrackKind | null {
  const kind: EntityKind | undefined = c.characters.some((e) => e.id === targetId) ? 'character' : c.props.some((e) => e.id === targetId) ? 'prop'
    : c.cameras.some((e) => e.id === targetId) ? 'camera' : c.characterGroups.some((e) => e.id === targetId) ? 'group' : undefined
  return kind ?? null
}

export function ensureTrack(c: Composition, targetId: string, cameraName: string): [Composition, TrackRef] | null {
  const found = trackFor(c.animation, targetId)
  if (found) return [c, found]
  const kind = trackKind(c, targetId)
  if (!kind) return null
  if (kind === 'camera') {
    const main = targetId === MAIN_CAMERA_ID || c.cameras[0]?.id === targetId
    const label = c.cameras.find((e) => e.id === targetId)!.label
    const track = newCameraTrack(targetId, main ? cameraName : label, main && !c.animation.cameraTracks.some((tr) => tr.id === MAIN_CAMERA_TRACK_ID) ? MAIN_CAMERA_TRACK_ID : newId())
    const next = replaceTrack(c, 'camera', track)
    return [c.animation.activeCameraTrackId ? next : withTimeline(next, { activeCameraTrackId: track.id }), { kind, track }]
  }
  const track = kind === 'character' ? newCharacterTrack(targetId, newId()) : newPropTrack(targetId, newId())
  return [replaceTrack(c, kind, track), { kind, track }]
}

function groupCenter(c: Composition, id: string): Vec3 | null {
  const members = c.characterGroups.find((g) => g.id === id)?.members ?? []
  const points = members.map((m) => [...c.characters, ...c.props, ...c.emptyObjects].find((e) => e.id === m.id)?.position).filter((p): p is Vec3 => !!p)
  if (!points.length) return null
  return { x: points.reduce((s, p) => s + p.x, 0) / points.length, y: points.reduce((s, p) => s + p.y, 0) / points.length, z: points.reduce((s, p) => s + p.z, 0) / points.length }
}

function keyValues(c: Composition, targetId: string, props: TrackProperty[]): Record<string, unknown> {
  const ch = c.characters.find((e) => e.id === targetId)
  const prop = c.props.find((e) => e.id === targetId)
  const cam = c.cameras.find((e) => e.id === targetId)
  const out: Record<string, unknown> = {}
  for (const p of props) {
    if (p === 'pose' && ch) out.jointAngles = ch.jointAngles
    else if (cam && (p === 'position' || p === 'lookAt' || p === 'fov')) out[p] = cam[p]
    else if (cam && p === 'quaternion' && cam.cameraQuaternion) out.quaternion = cam.cameraQuaternion
    else if ((ch ?? prop) && (p === 'position' || p === 'rotation' || p === 'scale')) out[p] = (ch ?? prop)![p]
    else if (p === 'position' && c.characterGroups.some((g) => g.id === targetId)) out.position = groupCenter(c, targetId)
  }
  return out
}

export function setKey(c: Composition, targetId: string, props: TrackProperty[], time: number, cameraName: string, values?: Record<string, unknown>): Composition {
  const made = ensureTrack(c, targetId, cameraName)
  if (!made) return c
  const [next, { kind, track }] = made
  const v = values ?? keyValues(c, targetId, props)
  if (kind === 'character') {
    const tr = track as CharacterTrack
    const { jointAngles, ...transform } = v
    let out: CharacterTrack = tr
    if (Object.keys(transform).length) out = { ...out, transformKeyframes: upsertKey(out.transformKeyframes, { time, ...transform }) }
    if (jointAngles) out = { ...out, poseKeyframes: upsertKey(out.poseKeyframes, { time, jointAngles: jointAngles as CharacterTrack['poseKeyframes'][0]['jointAngles'] }) }
    return replaceTrack(next, kind, out)
  }
  const tr = track as PropTrack | CameraTrack
  return replaceTrack(next, kind, { ...tr, keyframes: upsertKey(tr.keyframes as { time: number }[], { time, ...v }) })
}

const strip = <K extends { time: number }>(keys: K[], time: number, prop: string) =>
  keys.map((k) => (sameTime(k.time, time) ? ({ ...k, [prop]: undefined } as K) : k)).filter((k) => Object.entries(k).some(([f, v]) => f !== 'time' && v !== undefined))

export function deleteKey(c: Composition, ref: TrackRef, prop: TrackProperty, time: number): Composition {
  if (ref.kind === 'character') {
    const tr = ref.track as CharacterTrack
    return replaceTrack(c, 'character', prop === 'pose'
      ? { ...tr, poseKeyframes: tr.poseKeyframes.filter((k) => !sameTime(k.time, time)) }
      : { ...tr, transformKeyframes: strip(tr.transformKeyframes, time, prop) })
  }
  const tr = ref.track as PropTrack | CameraTrack
  return replaceTrack(c, ref.kind, { ...tr, keyframes: strip(tr.keyframes as { time: number }[], time, prop) })
}

export function moveKey(c: Composition, ref: TrackRef, from: number, to: number): Composition {
  const shift = <K extends { time: number }>(keys: K[]) => keys.map((k) => (sameTime(k.time, from) ? { ...k, time: to } : k)).sort((a, b) => a.time - b.time)
  if (ref.kind === 'character') {
    const tr = ref.track as CharacterTrack
    return replaceTrack(c, 'character', { ...tr, transformKeyframes: shift(tr.transformKeyframes), poseKeyframes: shift(tr.poseKeyframes) })
  }
  const tr = ref.track as PropTrack | CameraTrack
  return replaceTrack(c, ref.kind, { ...tr, keyframes: shift(tr.keyframes as { time: number }[]) })
}

export function removeTrack(c: Composition, ref: TrackRef): Composition {
  const key = LISTS[ref.kind]
  const tl = c.animation
  return withTimeline(c, {
    [key]: (tl[key] as TrackBase[]).filter((tr) => tr.id !== ref.track.id),
    motionPaths: tl.motionPaths.filter((p) => p.id !== ref.track.motionPathId),
    activeCameraTrackId: tl.activeCameraTrackId === ref.track.id ? null : tl.activeCameraTrackId,
  })
}

export function patchTrack(c: Composition, ref: TrackRef, patch: Partial<TrackBase> & Record<string, unknown>): Composition {
  return replaceTrack(c, ref.kind, { ...ref.track, ...patch })
}

export function setSpeedCurve(c: Composition, ref: TrackRef, prop: TrackProperty, span: [number, number] | null, curve: SpeedCurve): Composition {
  if (!span) return patchTrack(c, ref, { speedCurve: curve })
  const rest = (ref.track.speedCurveSegments ?? []).filter((s) => !(s.propertyKey === prop && sameTime(s.start, span[0]) && sameTime(s.end, span[1])))
  return patchTrack(c, ref, { speedCurveSegments: [...rest, { propertyKey: prop, start: span[0], end: span[1], curve }] })
}

function moveSubject(c: Composition, cameraId: string, characterId: string | null): (t: number) => Subject {
  if (characterId && c.characters.some((e) => e.id === characterId)) {
    return (t) => {
      const ch = sampleComposition(c, t).characters.find((e) => e.id === characterId)!
      return { position: ch.position, yaw: ch.rotation.y }
    }
  }
  const cam = c.cameras.find((e) => e.id === cameraId)!
  const ground = { ...cam.lookAt, y: Math.max(0, cam.lookAt.y - 1.4) }
  const yaw = (Math.atan2(cam.position.x - cam.lookAt.x, cam.position.z - cam.lookAt.z) * 180) / Math.PI
  return () => ({ position: ground, yaw })
}

export function applyCameraMove(c: Composition, cameraId: string, move: CameraMove, append: boolean, cameraName: string, subjectId: string | null = null): Composition | null {
  const made = ensureTrack(c, cameraId, cameraName)
  if (!made) return null
  const [base, { track }] = made
  const tr = track as CameraTrack
  const end = Math.max(0, ...tr.keyframes.map((k) => k.time))
  const start = append && tr.keyframes.length ? end : 0
  const length = append ? Math.min(c.animation.duration - start, Math.max(1, c.animation.duration / 2)) : c.animation.duration
  if (length < 0.1) return null
  const cam = append && tr.keyframes.length
    ? sampleComposition({ ...base, animation: { ...base.animation, activeCameraTrackId: tr.id } }, start).cameras.find((e) => e.id === cameraId)!
    : c.cameras.find((e) => e.id === cameraId)!
  const result = cameraMove(move, { position: cam.position, lookAt: cam.lookAt, fov: cam.fov }, start, length, moveSubject(base, cameraId, subjectId))
  let keys = append ? tr.keyframes : []
  for (const k of result.keyframes) keys = upsertKey(keys, k)
  const next = replaceTrack(base, 'camera', { ...tr, keyframes: keys, interpolation: result.interpolation, motionPathId: undefined, motionPath: undefined })
  return withTimeline(next, { activeCameraTrackId: tr.id })
}

export function attachPath(c: Composition, targetId: string, shape: PathShape | null, points: MotionPath['bezierPoints'], cameraName: string, name: string): Composition {
  const made = ensureTrack(c, targetId, cameraName)
  if (!made) return c
  const [base, ref] = made
  const ch = c.characters.find((e) => e.id === targetId)
  const cam = c.cameras.find((e) => e.id === targetId)
  const origin: Vec3 = ch?.position ?? c.props.find((e) => e.id === targetId)?.position ?? cam?.position ?? groupCenter(c, targetId) ?? { x: 0, y: 0, z: 0 }
  const yaw = ((ch?.rotation.y ?? 0) * Math.PI) / 180
  const pts = shape
    ? shapePoints(
        shape,
        { ...origin, y: cam ? origin.y : 0 },
        { ...origin, y: cam ? origin.y : 0 },
        cam ? { x: cam.lookAt.x - cam.position.x, y: 0, z: cam.lookAt.z - cam.position.z } : { x: Math.sin(yaw), y: 0, z: Math.cos(yaw) },
      )
    : points!
  const path = { ...makePath(pts, 0, c.animation.duration, name), orientToPath: !cam }
  const tl = base.animation
  const next = withTimeline(base, { motionPaths: [...tl.motionPaths.filter((p) => p.id !== ref.track.motionPathId), path] })
  return replaceTrack(next, ref.kind, { ...ref.track, motionPathId: path.id, motionPathStart: undefined, motionPathEnd: undefined, motionPathOffset: undefined, motionPath: undefined })
}

export function patchPath(c: Composition, path: MotionPath): Composition {
  return withTimeline(c, { motionPaths: c.animation.motionPaths.map((p) => (p.id === path.id ? { ...path, points: bezierPointsOf(path).map((b) => b.anchor) } : p)) })
}

export function detachPath(c: Composition, ref: TrackRef): Composition {
  const id = ref.track.motionPathId
  return replaceTrack(withTimeline(c, { motionPaths: c.animation.motionPaths.filter((p) => p.id !== id) }), ref.kind, { ...ref.track, motionPathId: undefined, motionPath: undefined })
}

export function addMotionClip(c: Composition, targetId: string, motion: MotionClip['motion'], start: number, cameraName: string): Composition {
  const made = ensureTrack(c, targetId, cameraName)
  if (!made || made[1].kind !== 'character') return c
  const [base, ref] = made
  const tr = ref.track as CharacterTrack
  const end = Math.min(c.animation.duration, ...tr.motionClips.filter((m) => !m.layer && m.start > start).map((m) => m.start))
  const clips = [...tr.motionClips.filter((m) => m.layer || m.end <= start || m.start >= end), { id: newId(), motion, start, end }].sort((a, b) => a.start - b.start)
  return replaceTrack(base, 'character', { ...tr, motionClips: clips })
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

export function autoKey(prev: Composition, next: Composition, time: number, cameraName: string): Composition {
  let out = next
  const scan = <T extends { id: string }>(before: T[], after: T[], fields: (keyof T & TrackProperty)[], extra?: (a: T, b: T) => TrackProperty[]) => {
    for (const e of after) {
      const old = before.find((x) => x.id === e.id)
      if (!old) continue
      const changed = [...fields.filter((f) => !same(old[f], e[f])), ...(extra?.(old, e) ?? [])]
      if (changed.length) out = setKey(out, e.id, changed, time, cameraName)
    }
  }
  scan(prev.characters, next.characters, ['position', 'rotation', 'scale'], (a, b) => (same(a.jointAngles, b.jointAngles) ? [] : ['pose']))
  scan(prev.props, next.props, ['position', 'rotation', 'scale'])
  scan(prev.cameras, next.cameras, ['position', 'lookAt', 'fov'])
  return out
}

export const isActive = (c: Composition, track: TrackBase) => activeCameraTrack(c.animation)?.id === track.id
