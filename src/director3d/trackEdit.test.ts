import { describe, expect, it } from 'vitest'

import { compile } from './agent/compile'
import { validate } from './agent/validate'
import { MAIN_CAMERA_ID, MAIN_CAMERA_TRACK_ID, newComposition, type CameraTrack, type CharacterTrack, type Composition, type PropTrack } from './model'
import {
  addMotionClip, applyCameraMove, attachPath, autoKey, deleteKey, detachPath, ensureTrack, isActive, moveKey, patchTrack, removeTrack, setKey, trackFor, tracksOf,
} from './trackEdit'

const scene = (): Composition =>
  compile(
    validate({
      commands: [
        { op: 'add_character', ref: 'hero', at: { x: 0, z: 0.5 } },
        { op: 'add_prop', ref: 'box', asset: 'cube', at: { x: 0.5, z: 0.5 } },
        { op: 'add_camera', ref: 'side', shot_size: 'full', side: 'left' },
        { op: 'add_group', ref: 'pair', members: ['hero', 'box'] },
      ],
    }),
    newComposition('Main'),
    {},
  ).composition

const ids = (c: Composition) => ({ hero: c.characters[0].id, box: c.props[0].id, side: c.cameras[1].id, pair: c.characterGroups[0].id })
const character = (c: Composition, id: string) => trackFor(c.animation, id)!.track as CharacterTrack
const keyed = (c: Composition, id: string) => trackFor(c.animation, id)!.track as PropTrack | CameraTrack

describe('ensureTrack', () => {
  it('creates one track per target and reuses it', () => {
    const c = scene()
    const { hero, box, pair } = ids(c)
    const [withHero, ref] = ensureTrack(c, hero, 'Camera')!
    expect(ref.kind).toBe('character')
    expect(ensureTrack(withHero, hero, 'Camera')![0]).toBe(withHero)
    expect(ensureTrack(c, box, 'Camera')![1].kind).toBe('prop')
    expect(ensureTrack(c, pair, 'Camera')![1].kind).toBe('group')
    expect(ensureTrack(c, 'missing', 'Camera')).toBeNull()
    expect(c.animation.characterTracks).toEqual([])
  })

  it('gives the main camera the main track and makes the first camera track active', () => {
    const c = scene()
    const { side } = ids(c)
    const [next, ref] = ensureTrack(c, MAIN_CAMERA_ID, 'Camera')!
    expect(ref.track.id).toBe(MAIN_CAMERA_TRACK_ID)
    expect((ref.track as CameraTrack).name).toBe('Camera')
    expect(next.animation.activeCameraTrackId).toBe(MAIN_CAMERA_TRACK_ID)
    expect(isActive(next, ref.track)).toBe(true)
    const [both, other] = ensureTrack(next, side, 'Camera')!
    expect((other.track as CameraTrack).name).toBe('side')
    expect(both.animation.activeCameraTrackId).toBe(MAIN_CAMERA_TRACK_ID)
    expect(isActive(both, other.track)).toBe(false)
    expect(tracksOf(both.animation).map((r) => r.kind)).toEqual(['camera', 'camera'])
  })
})

describe('keys', () => {
  it('reads the keyed values from the scene', () => {
    const c = scene()
    const { hero, box, pair } = ids(c)
    const posed = setKey(c, hero, ['position', 'pose'], 2, 'Camera')
    expect(character(posed, hero).transformKeyframes).toEqual([{ time: 2, position: c.characters[0].position }])
    expect(character(posed, hero).poseKeyframes).toEqual([{ time: 2, jointAngles: c.characters[0].jointAngles }])
    expect(keyed(setKey(c, box, ['rotation', 'scale'], 1, 'Camera'), box).keyframes).toEqual([{ time: 1, rotation: c.props[0].rotation, scale: c.props[0].scale }])
    const cam = keyed(setKey(c, MAIN_CAMERA_ID, ['position', 'lookAt', 'fov', 'quaternion'], 0, 'Camera'), MAIN_CAMERA_ID).keyframes[0]
    expect(cam).toEqual({ time: 0, position: c.cameras[0].position, lookAt: c.cameras[0].lookAt, fov: c.cameras[0].fov })
    const center = keyed(setKey(c, pair, ['position'], 0, 'Camera'), pair).keyframes[0] as { position: { x: number } }
    expect(center.position.x).toBeCloseTo((c.characters[0].position.x + c.props[0].position.x) / 2)
    expect(setKey(c, 'missing', ['position'], 0, 'Camera')).toBe(c)
  })

  it('takes given values, merges keys at one time, deletes and moves them', () => {
    const c = scene()
    const { hero, box } = ids(c)
    let next = setKey(c, hero, ['position'], 1, 'Camera', { position: { x: 1, y: 0, z: 1 } })
    next = setKey(next, hero, ['rotation'], 1, 'Camera', { rotation: { x: 0, y: 90, z: 0 } })
    next = setKey(next, hero, ['pose'], 3, 'Camera')
    expect(character(next, hero).transformKeyframes).toEqual([{ time: 1, position: { x: 1, y: 0, z: 1 }, rotation: { x: 0, y: 90, z: 0 } }])

    const moved = moveKey(next, trackFor(next.animation, hero)!, 1, 4)
    expect(character(moved, hero).transformKeyframes[0].time).toBe(4)
    expect(character(moved, hero).poseKeyframes[0].time).toBe(3)

    const lessOne = deleteKey(next, trackFor(next.animation, hero)!, 'rotation', 1)
    expect(character(lessOne, hero).transformKeyframes).toEqual([{ time: 1, position: { x: 1, y: 0, z: 1 }, rotation: undefined }])
    const none = deleteKey(lessOne, trackFor(lessOne.animation, hero)!, 'position', 1)
    expect(character(none, hero).transformKeyframes).toEqual([])
    expect(character(deleteKey(next, trackFor(next.animation, hero)!, 'pose', 3), hero).poseKeyframes).toEqual([])

    let props = setKey(c, box, ['position'], 2, 'Camera')
    props = setKey(props, box, ['position'], 0, 'Camera', { position: { x: 9, y: 0, z: 9 } })
    expect(keyed(props, box).keyframes.map((k) => k.time)).toEqual([0, 2])
    expect(keyed(moveKey(props, trackFor(props.animation, box)!, 0, 5), box).keyframes.map((k) => k.time)).toEqual([2, 5])
    expect(keyed(deleteKey(props, trackFor(props.animation, box)!, 'position', 2), box).keyframes.map((k) => k.time)).toEqual([0])
  })

  it('keys what changed between two scenes', () => {
    const c = scene()
    const { hero, box } = ids(c)
    const next: Composition = {
      ...c,
      characters: [{ ...c.characters[0], position: { x: 3, y: 0, z: 3 }, jointAngles: { ...c.characters[0].jointAngles, head: { ...c.characters[0].jointAngles.head, nod: 10 } } }],
      cameras: [{ ...c.cameras[0], fov: 30 }, c.cameras[1]],
    }
    const out = autoKey(c, next, 2, 'Camera')
    expect(character(out, hero).transformKeyframes).toEqual([{ time: 2, position: { x: 3, y: 0, z: 3 } }])
    expect(character(out, hero).poseKeyframes).toHaveLength(1)
    expect(keyed(out, MAIN_CAMERA_ID).keyframes).toEqual([{ time: 2, fov: 30 }])
    expect(trackFor(out.animation, box)).toBeUndefined()
    expect(autoKey(c, c, 2, 'Camera')).toBe(c)
  })
})

describe('tracks', () => {
  it('patches and removes a track with its path and active state', () => {
    const c = scene()
    const { hero } = ids(c)
    const withPath = attachPath(setKey(c, hero, ['position'], 0, 'Camera'), hero, 'ring', undefined, 'Camera', 'Ring')
    const ref = trackFor(withPath.animation, hero)!
    expect(withPath.animation.motionPaths).toHaveLength(1)
    expect(ref.track.motionPathId).toBe(withPath.animation.motionPaths[0].id)
    expect(trackFor(patchTrack(withPath, ref, { interpolation: 'catmullRom' }).animation, hero)!.track.interpolation).toBe('catmullRom')

    const detached = detachPath(withPath, ref)
    expect(detached.animation.motionPaths).toEqual([])
    expect(trackFor(detached.animation, hero)!.track.motionPathId).toBeUndefined()

    const removed = removeTrack(withPath, ref)
    expect(removed.animation.characterTracks).toEqual([])
    expect(removed.animation.motionPaths).toEqual([])

    const [cams, camRef] = ensureTrack(c, MAIN_CAMERA_ID, 'Camera')!
    expect(removeTrack(cams, camRef).animation.activeCameraTrackId).toBeNull()
  })

  it('places motion clips up to the next clip and replaces the ones they cover', () => {
    const c = scene()
    const { hero, box } = ids(c)
    const clips = (x: Composition) => character(x, hero).motionClips.map((m) => [m.motion, m.start, m.end])
    const one = addMotionClip(c, hero, 'walk', 4, 'Camera')
    expect(clips(one)).toEqual([['walk', 4, c.animation.duration]])
    const two = addMotionClip(one, hero, 'run', 1, 'Camera')
    expect(clips(two)).toEqual([['run', 1, 4], ['walk', 4, c.animation.duration]])
    expect(clips(addMotionClip(two, hero, 'wave', 1, 'Camera'))).toEqual([['wave', 1, 4], ['walk', 4, c.animation.duration]])
    expect(addMotionClip(c, box, 'walk', 0, 'Camera')).toBe(c)
  })

  it('writes a camera move onto the camera track', () => {
    const c = scene()
    const moved = applyCameraMove(c, MAIN_CAMERA_ID, 'orbit', false, 'Camera')!
    const track = keyed(moved, MAIN_CAMERA_ID)
    expect(track.keyframes.length).toBeGreaterThan(1)
    expect(track.keyframes[0].time).toBe(0)
    expect(Math.max(...track.keyframes.map((k) => k.time))).toBe(c.animation.duration)
    expect(applyCameraMove(moved, MAIN_CAMERA_ID, 'pushIn', true, 'Camera')).toBeNull()
    const appended = keyed(applyCameraMove(setKey(c, MAIN_CAMERA_ID, ['position'], 2, 'Camera'), MAIN_CAMERA_ID, 'pushIn', true, 'Camera')!, MAIN_CAMERA_ID).keyframes
    expect([appended[0].time, appended.at(-1)!.time]).toEqual([2, 2 + c.animation.duration / 2])
    expect(applyCameraMove(c, 'missing', 'orbit', false, 'Camera')).toBeNull()
  })
})
