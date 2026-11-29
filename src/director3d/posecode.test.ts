import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { newComposition, vec, type CharacterTrack, type Composition } from './model'
import { addCharacter } from './ops'
import { applyMotion, compilePosecode, extractPosecode, PosecodeError, writeMotion } from './posecode'
import { bodyPreset } from './presets'
import { Rig } from './rig'

const doc = (steps: string, start = 'standing') => `posecode exercise "Test"\n  rig humanoid\n  pose start = ${start}\n${steps}`
const last = (src: string) => { const m = compilePosecode(src); return m.poses[m.poses.length - 1].jointAngles }

describe('posecode to mannequin joints', () => {
  it('maps flexion, abduction and rotation onto raise, straddle and turn', () => {
    const a = last(doc('  step "a" 1s flow:\n    shoulders: flex 90\n    hips: flex 45\n    knees: flex 60\n    elbow_left: flex 90\n'))
    expect(a.l_arm.raise).toBe(90)
    expect(a.r_arm.raise).toBe(90)
    expect(a.l_leg.raise).toBe(45)
    expect(a.l_knee.bend).toBe(60)
    expect(a.l_elbow.bend).toBe(98)
    expect(a.r_elbow.bend).toBe(8)
    const b = last(doc('  step "a" 1s flow:\n    shoulders: abduct 80\n    shoulders: rotate-in 30\n    hips: rotate-out 20\n    spine: twist-left 20\n    head: abduct 10\n'))
    expect([b.l_arm.straddle, b.r_arm.straddle]).toEqual([80, 80])
    expect([b.l_arm.turn, b.r_arm.turn]).toEqual([60, 60])
    expect([b.l_leg.turn, b.r_leg.turn]).toEqual([20, 20])
    expect(b.torso.turn).toBe(20)
    expect(b.head.tilt).toBe(-10)
  })

  it('moves the real rig the way the words say', () => {
    const rig = new Rig(null, bodyPreset('mannequin'), false)
    const at = (name: string) => { let o: THREE.Object3D | undefined; rig.object.traverse((x) => { if (x.name === name) o = x }); rig.object.updateMatrixWorld(true); return o!.getWorldPosition(new THREE.Vector3()) }
    rig.pose(last(doc('  step "a" 1s flow:\n    shoulders: flex 90\n')))
    expect(at('hand_leaf_l').z).toBeGreaterThan(0.4)
    rig.pose(last(doc('  step "a" 1s flow:\n    shoulders: abduct 90\n')))
    expect(at('hand_leaf_l').x).toBeGreaterThan(0.6)
    expect(at('hand_leaf_r').x).toBeLessThan(-0.6)
    rig.pose(last(doc('  step "a" 1s flow:\n    elbows: flex 90\n')))
    expect(at('hand_leaf_l').z).toBeGreaterThan(0.25)
    rig.pose(last(doc('  step "a" 1s flow:\n    knees: flex 90\n')))
    expect(at('ball_leaf_l').z).toBeLessThan(-0.2)
    rig.pose(last(doc('  step "a" 1s flow:\n    spine: flex 40\n')))
    expect(at('head_leaf').z).toBeGreaterThan(0.2)
  })

  it('lays steps out in time with easing samples and repeats', () => {
    const m = compilePosecode(doc('  step "down" 1.5s settle:\n    knees: flex 90\n  step "up" 1s flow:\n    knees: flex 0\n  repeat 2\n'))
    expect(m.duration).toBe(5)
    expect(m.poses[0].time).toBe(0)
    expect(m.poses.at(-1)!.time).toBe(5)
    expect(m.poses.find((p) => p.time === 1.5)!.jointAngles.l_knee.bend).toBe(90)
    // settle has done most of the move a quarter of the way in
    expect(m.poses.find((p) => p.time === 0.375)!.jointAngles.l_knee.bend).toBeGreaterThan(45)
  })

  it('starts seated and carries travel and turns', () => {
    const seated = compilePosecode(doc('  step "a" 1s flow:\n    shoulders: flex 20\n', 'seated'))
    expect(seated.poses[0].jointAngles.l_leg.raise).toBe(90)
    const m = compilePosecode(doc('  step "walk" 2s linear:\n    travel: 0 2\n  step "turn" 1s flow:\n    turn: 90\n'))
    expect(m.root.at(-1)).toEqual({ time: 3, x: 0, z: 2, turn: 90 })
  })

  it('reports parser errors', () => {
    expect(() => compilePosecode('posecode exercise "x"\n  rig humanoid\n  step "a" 1s flow:\n    knees: wiggle 3\n')).toThrow(PosecodeError)
  })

  it('takes the posecode block out of a reply', () => {
    expect(extractPosecode('Here you go:\n```posecode\nposecode exercise "a"\n  rig humanoid\n```\nEnjoy')).toBe('posecode exercise "a"\n  rig humanoid\n')
  })

  it('asks again with the errors when the first try does not parse', async () => {
    const prompts: string[] = []
    const replies = ['```\nposecode exercise "a"\n  step "x" 1s flow:\n    knees: wiggle 3\n```', '```posecode\n' + doc('  step "a" 1s flow:\n    knees: flex 30\n') + '```']
    const out = await writeMotion('bend the knees', async (p) => { prompts.push(p); return replies.shift()! })
    expect(out.motion.duration).toBe(1)
    expect(prompts[1]).toContain('The parser rejected it')
  })
})

describe('applyMotion', () => {
  const scene = (): [Composition, string] => {
    const [c, id] = addCharacter(newComposition('Camera'), 'mannequin', vec(1, 0, 2), 90)
    return [c, id]
  }

  it('adds pose keys from the start time and grows the timeline', () => {
    const [c, id] = scene()
    const m = compilePosecode(doc('  step "a" 4s flow:\n    shoulders: flex 90\n'))
    const out = applyMotion({ ...c, animation: { ...c.animation, duration: 3 } }, id, m, 2, 'Camera')
    const track = out.animation.characterTracks.find((tr) => tr.targetId === id) as CharacterTrack
    expect(track.poseKeyframes[0].time).toBe(2)
    expect(track.poseKeyframes.at(-1)!.time).toBe(6)
    expect(out.animation.duration).toBe(6)
  })

  it('turns travel into world positions in the character frame', () => {
    const [c, id] = scene()
    const yaw = c.characters.find((e) => e.id === id)!.rotation.y
    const m = compilePosecode(doc('  step "walk" 2s linear:\n    travel: 0 2\n'))
    const out = applyMotion(c, id, m, 0, 'Camera')
    const keys = (out.animation.characterTracks.find((tr) => tr.targetId === id) as CharacterTrack).transformKeyframes
    const end = keys.at(-1)!
    const rad = (yaw * Math.PI) / 180
    expect(end.position!.x).toBeCloseTo(1 + 2 * Math.sin(rad), 2)
    expect(end.position!.z).toBeCloseTo(2 + 2 * Math.cos(rad), 2)
  })
})
