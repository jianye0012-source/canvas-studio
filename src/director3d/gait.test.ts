import { describe, expect, it } from 'vitest'

import { GAIT_PERIOD, gaitAngles, motionAngles } from './gait'
import { cloneAngles, DEFAULT_JOINT_ANGLES, newComposition, type CharacterTrack, type Composition, type JointAngles, type Vec3 } from './model'
import { addCharacter, groupEntities } from './ops'
import { POSES } from './presets'
import { sampleComposition } from './timeline'
import { clipped } from '../__tests__/clips'

const flat = (a: JointAngles) => Object.values(a).flatMap((j) => Object.values(j as Record<string, number>))
const gap = (a: JointAngles, b: JointAngles) => Math.max(...flat(a).map((v, i) => Math.abs(v - flat(b)[i])))

function walker(keys: [number, Vec3][], autoWalk = true): Composition {
  const [c, id] = addCharacter(newComposition('Main'), 'mannequin', { x: 0, y: 0, z: 0 })
  const track: CharacterTrack = {
    id: 't', targetId: id, poseKeyframes: [], motionClips: [], autoWalk, interpolation: 'linear', transformKeyframes: keys.map(([time, position]) => ({ time, position })),
  }
  return { ...c, animation: { ...c.animation, characterTracks: [track] } }
}

const at = (c: Composition, t: number) => sampleComposition(c, t).characters[0].jointAngles

describe('walk gait', () => {
  it('stands upright at phase 0: only the slight forward lean and the bent elbows of the walk', () => {
    const a = gaitAngles(0)
    expect(gap({ ...a, body: DEFAULT_JOINT_ANGLES.body, l_elbow: DEFAULT_JOINT_ANGLES.l_elbow, r_elbow: DEFAULT_JOINT_ANGLES.r_elbow }, DEFAULT_JOINT_ANGLES)).toBeCloseTo(0)
    expect(a.body.bend).toBeCloseTo(1.5)
    expect([a.l_elbow.bend, a.r_elbow.bend]).toEqual([23, 23])
  })

  it('swings the right leg and the left arm forward at a quarter stride, and the other pair at three quarters', () => {
    const a = gaitAngles(GAIT_PERIOD / 4)
    expect([a.r_leg.raise, a.l_leg.raise, a.r_knee.bend, a.l_knee.bend]).toEqual([24, -24, 28, 4].map((v) => expect.closeTo(v)))
    expect([a.l_arm.raise, a.r_arm.raise, a.l_elbow.bend, a.r_elbow.bend]).toEqual([15, -25, 28, 23].map((v) => expect.closeTo(v)))
    expect([a.body.bend, a.body.tilt, a.torso.turn, a.torso.tilt]).toEqual([2.7, 1.1, -2.8, -0.8].map((v) => expect.closeTo(v)))
    const b = gaitAngles((3 * GAIT_PERIOD) / 4)
    expect([b.r_leg.raise, b.l_leg.raise, b.r_knee.bend, b.l_knee.bend]).toEqual([-24, 24, 4, 28].map((v) => expect.closeTo(v)))
  })

  it('repeats every 0.6 s, runs 1.55 times as fast with a longer stride and bent arms, and moves smoothly', () => {
    expect(GAIT_PERIOD).toBeCloseTo(0.598, 3)
    expect(gap(gaitAngles(GAIT_PERIOD + 0.1), gaitAngles(0.1))).toBeCloseTo(0)
    expect(gap(motionAngles('run', GAIT_PERIOD / 1.55 + 0.1), motionAngles('run', 0.1))).toBeCloseTo(0)
    const run = motionAngles('run', GAIT_PERIOD / 1.55 / 4)
    expect([run.r_leg.raise, run.l_leg.raise, run.r_knee.bend, run.l_knee.bend]).toEqual([48, -28, 96, 26].map((v) => expect.closeTo(v)))
    expect(run.l_elbow.bend).toBeGreaterThan(75)
    expect(run.body.bend).toBeGreaterThan(gaitAngles(GAIT_PERIOD / 4).body.bend)
    for (let t = 0; t < GAIT_PERIOD; t += 0.01) expect(gap(motionAngles('run', t), motionAngles('run', t + 0.001))).toBeLessThan(1.5)
  })
})

describe('auto walk on the timeline', () => {
  const c = walker([[0, { x: 0, y: 0, z: 0 }], [8, { x: 0, y: 0, z: 8 }]])
  const own = c.characters[0].jointAngles

  it('plays the gait on the timeline clock while the character moves, upright on the first frame', () => {
    expect(gap(at(c, 0), gaitAngles(0))).toBe(0)
    expect(at(c, GAIT_PERIOD / 4).r_leg.raise).toBeCloseTo(24)
    expect(gap(at(c, 5), gaitAngles(5))).toBe(0)
  })

  it('stands in its own pose once it stops after the last key, and never walks in place or with auto walk off', () => {
    expect(gap(at(c, 8), gaitAngles(8))).toBe(0)
    expect(at(c, 8.1)).toBe(own)
    expect(at(walker([[0, { x: 1, y: 0, z: 1 }], [8, { x: 1, y: 0, z: 1 }]]), 4)).toEqual(own)
    expect(at(walker([[0, { x: 0, y: 0, z: 0 }], [8, { x: 0, y: 0, z: 8 }]], false), 4)).toEqual(own)
  })

  it('walks the members of a moving group that have no track of their own', () => {
    const [one, a] = addCharacter(newComposition('Main'), 'mannequin', { x: 0, y: 0, z: 0 })
    const [two, b] = addCharacter(one, 'mannequin', { x: 2, y: 0, z: 0 })
    const [g, group] = groupEntities(two, [{ kind: 'character', id: a }, { kind: 'character', id: b }])!
    const gt = { id: 'g', targetId: group, interpolation: 'linear' as const, keyframes: [{ time: 0, position: { x: 1, y: 0, z: 0 } }, { time: 4, position: { x: 1, y: 0, z: 4 } }] }
    const still: CharacterTrack = { id: 't', targetId: b, poseKeyframes: [], motionClips: [], autoWalk: true, interpolation: 'linear', transformKeyframes: [] }
    const c2 = { ...g, animation: { ...g.animation, groupTracks: [gt], characterTracks: [still] } }
    const [ma, mb] = sampleComposition(c2, 1).characters
    expect(gap(ma.jointAngles, gaitAngles(1))).toBe(0)
    expect(mb.jointAngles).toBe(g.characters[1].jointAngles)
  })
})

describe('walk and run clips', () => {
  it('play the gait from an upright first frame at the clip start, and the run cycle from the run clip start', () => {
    const base = walker([])
    const id = base.characters[0].id
    const c = clipped(clipped(base, id, 'run', 3), id, 'walk', 1)
    expect(at(c, 0.5)).toEqual(base.characters[0].jointAngles)
    expect(gap(at(c, 1), gaitAngles(0))).toBe(0)
    expect(at(c, 1 + GAIT_PERIOD / 4).r_leg.raise).toBeCloseTo(24)
    expect(gap(at(c, 3), gaitAngles(2))).toBe(0)
    expect(gap(at(c, 3.2), motionAngles('run', 0.2))).toBeCloseTo(0)
    expect(at(c, 3 + (5 * GAIT_PERIOD) / 1.55 / 4).r_leg.raise).toBeCloseTo(48)
    const walkLegs = Array.from({ length: 60 }, (_, i) => at(c, 1 + i / 60)).flatMap((a) => [a.l_leg.raise, a.r_leg.raise, a.l_knee.bend, a.r_knee.bend])
    expect(Math.max(...walkLegs.map(Math.abs))).toBeLessThanOrEqual(28)
  })

  it('eases into the run over its first 0.2 s from the pose before the clip', () => {
    const base = walker([])
    const id = base.characters[0].id
    const own = base.characters[0].jointAngles
    const alone = clipped(base, id, 'run', 2)
    expect(gap(at(alone, 2.0001), own)).toBeLessThan(0.5)
    expect(gap(at(alone, 2.1), motionAngles('run', 0.1, own))).toBeCloseTo(0)
    expect(at(alone, 2.1).l_knee.bend).toBeGreaterThan(own.l_knee.bend)
    expect(at(alone, 2.1).l_knee.bend).toBeLessThan(motionAngles('run', 0.1).l_knee.bend)
    expect(gap(at(alone, 2.25), motionAngles('run', 0.25))).toBeCloseTo(0)
    for (let t = 1.95; t < 2.3; t += 0.01) expect(gap(at(alone, t), at(alone, t + 0.005))).toBeLessThan(10)
    const afterWalk = clipped(clipped(base, id, 'run', 3), id, 'walk', 1)
    expect(gap(at(afterWalk, 3.0001), gaitAngles(2))).toBeLessThan(0.5)
  })

  it('plays the first clip that holds the time when two overlap', () => {
    const base = walker([])
    const tr = base.animation.characterTracks[0]
    const motionClips = [{ id: 'a', motion: 'wave' as const, start: 0, end: 3 }, { id: 'b', motion: 'walk' as const, start: 1, end: 2 }]
    const c = { ...base, animation: { ...base.animation, characterTracks: [{ ...tr, motionClips }] } }
    expect(at(c, 1.5).r_arm.raise).toBeGreaterThan(100)
  })

  it('speed the stride up with the clip rate', () => {
    const base = walker([])
    const c = clipped(base, base.characters[0].id, 'walk', 0)
    const tr = c.animation.characterTracks[0]
    const fast = { ...c, animation: { ...c.animation, characterTracks: [{ ...tr, motionClips: tr.motionClips.map((m) => ({ ...m, speed: 2 })) }] } }
    expect(gap(at(fast, 0.3), gaitAngles(0.6))).toBe(0)
  })
})

describe('moving in the chosen pose', () => {
  const posed = (poses: [number, keyof typeof POSES | 'default'][], base?: keyof typeof POSES) => {
    const c = walker([[0, { x: 0, y: 0, z: 0 }], [2, { x: 4, y: 0, z: 0 }]])
    const tr = c.animation.characterTracks[0]
    const angles = (p: keyof typeof POSES | 'default') => cloneAngles(p === 'default' ? DEFAULT_JOINT_ANGLES : POSES[p])
    const characters = base ? c.characters.map((ch) => ({ ...ch, jointAngles: angles(base) })) : c.characters
    return { ...c, characters, animation: { ...c.animation, characterTracks: [{ ...tr, poseKeyframes: poses.map(([time, p]) => ({ time, jointAngles: angles(p) })) }] } }
  }

  it('runs between run keys and runs into a run key from the default pose', () => {
    for (const t of [0.3, 1, 1.34]) {
      expect(gap(at(posed([[0, 'run'], [2, 'run']]), t), motionAngles('run', t))).toBe(0)
      expect(gap(at(posed([[2, 'run']]), t), motionAngles('run', t))).toBe(0)
      expect(gap(at(posed([[0, 'default'], [2, 'run']]), t), motionAngles('run', t))).toBe(0)
    }
  })

  it('runs with the run preset on the character itself when the track has no pose keys', () => {
    expect(gap(at(posed([], 'run'), 1), motionAngles('run', 1))).toBe(0)
  })

  const keyed = (own: JointAngles) => {
    const c = posed([])
    return { ...c, animation: { ...c.animation, characterTracks: [{ ...c.animation.characterTracks[0], poseKeyframes: [{ time: 0, jointAngles: own }] }] } }
  }

  it('walks with the walk preset, the default pose, the standing preset or legs of its own, and walks to a key that sits down', () => {
    expect(gap(at(posed([[0, 'walk'], [2, 'walk']]), 1), gaitAngles(1))).toBe(0)
    expect(gap(at(posed([[0, 'default'], [2, 'default']]), 1), gaitAngles(1))).toBe(0)
    expect(gap(at(posed([[0, 'stand'], [2, 'stand']]), 1), gaitAngles(1))).toBe(0)
    expect(gap(at(posed([], 'stand'), 1), gaitAngles(1))).toBe(0)
    const own = cloneAngles(POSES.sit)
    own.l_knee.bend -= 30
    expect(gap(at(keyed(own), 1), gaitAngles(1))).toBe(0)
    expect(gap(at(posed([[0, 'default'], [2, 'sit']]), 1), gaitAngles(1))).toBe(0)
    expect(at(posed([[0, 'default'], [2, 'sit']]), 2.5)).toEqual(POSES.sit)
  })

  it('holds a still preset such as sitting or crouching while it moves', () => {
    for (const t of [0.3, 1, 1.34]) {
      expect(at(posed([[0, 'sit'], [2, 'sit']]), t)).toEqual(POSES.sit)
      expect(at(posed([[0, 'crouch'], [2, 'crouch']]), t)).toEqual(POSES.crouch)
    }
    expect(at(posed([], 'sit'), 1)).toEqual(POSES.sit)
    expect(gap(at(posed([[0, 'sit'], [2, 'crouch']]), 1), POSES.sit)).toBeGreaterThan(1)
  })

  it('keeps sitting with the head or arms moved, and keeps running with the arms moved', () => {
    const nod = cloneAngles(POSES.sit)
    nod.head.nod += 12
    nod.r_arm.raise += 30
    expect(at(keyed(nod), 1)).toEqual(nod)
    const arms = cloneAngles(POSES.run)
    arms.l_arm.raise += 25
    arms.r_elbow.bend -= 20
    expect(gap(at(keyed(arms), 1), motionAngles('run', 1))).toBe(0)
  })

  it('moves group members without a track of their own in their own preset', () => {
    const [one, a] = addCharacter(newComposition('Main'), 'mannequin', { x: 0, y: 0, z: 0 }, 0, { jointAngles: cloneAngles(POSES.run) })
    const [two, b] = addCharacter(one, 'mannequin', { x: 2, y: 0, z: 0 }, 0, { jointAngles: cloneAngles(POSES.sit) })
    const [g, group] = groupEntities(two, [{ kind: 'character', id: a }, { kind: 'character', id: b }])!
    const gt = { id: 'g', targetId: group, interpolation: 'linear' as const, keyframes: [{ time: 0, position: { x: 1, y: 0, z: 0 } }, { time: 4, position: { x: 1, y: 0, z: 4 } }] }
    const [ma, mb] = sampleComposition({ ...g, animation: { ...g.animation, groupTracks: [gt] } }, 1).characters
    expect(gap(ma.jointAngles, motionAngles('run', 1))).toBe(0)
    expect(mb.jointAngles).toEqual(POSES.sit)
  })
})
