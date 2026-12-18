import * as THREE from 'three'

import { disposeObject } from '../three/dispose'
import { HELPER_LAYER } from './engine'
import { keyTrail, type Trail } from './keyTrail'
import type { Composition, MotionPath, Vec3 } from './model'
import { bezierPointsOf, polyline } from './paths'
import { ANCHOR_COLOR, KEY_COLOR, LINE_COLOR, editing } from './pathView'
import { sameTime, trackPath } from './timeline'
import type { Picked } from './timelineState'
import type { TrackRef } from './trackEdit'

export const PATH_COLOR = '#5ddcff'
export const MARK_COLOR = '#ffffff'
const KNOB_COLOR = '#b8c2cc'

export interface Handle { path: MotionPath; index: number; role: 'anchor' | 'in' | 'out'; offset?: Vec3 }
export interface TrailKey { trackId: string; targetId: string; time: number; position: Vec3 }

const v3 = (p: Vec3) => new THREE.Vector3(p.x, p.y, p.z)
const shift = (p: Vec3, o: Vec3 | undefined): Vec3 => (o ? { x: p.x + o.x, y: p.y + o.y, z: p.z + o.z } : p)

function helper<T extends THREE.Object3D>(o: T): T {
  o.layers.set(HELPER_LAYER)
  o.traverse((x) => x.layers.set(HELPER_LAYER))
  o.renderOrder = 10
  return o
}

export function clearMeshes(group: THREE.Object3D) {
  disposeObject(group)
  group.clear()
}

export function lineOf(points: Vec3[], color = PATH_COLOR, opacity = 1) {
  const material = new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity })
  return helper(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points.map(v3)), material))
}

function tubeOf(points: Vec3[], color: string, opacity: number) {
  const curve = new THREE.CurvePath<THREE.Vector3>()
  for (let i = 1; i < points.length; i++) curve.add(new THREE.LineCurve3(v3(points[i - 1]), v3(points[i])))
  const material = new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity })
  return helper(new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(2, 2 * points.length), 0.018, 6, false), material))
}

export function dot(p: Vec3, r: number, color: string) {
  const m = helper(new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true })))
  m.position.copy(v3(p))
  return m
}

function drawPath(group: THREE.Group, kind: TrackRef['kind'], path: MotionPath, picked: Picked | null) {
  const base = path.offset
  const points = polyline(path).map((p) => shift(p, base))
  const on = picked?.kind !== 'key' && picked?.pathId === path.id
  group.add(tubeOf(points, LINE_COLOR[kind], on ? 0.56 : 0.42))
  const line = lineOf(points, LINE_COLOR[kind], on ? 1 : 0.8)
  line.userData.pathId = path.id
  group.add(line)
  if (!editing(picked, path.id)) return
  const at = picked?.kind === 'point' ? picked.index : -1
  bezierPointsOf(path).forEach((b, index) => {
    const anchor = dot(shift(b.anchor, base), index === at ? 0.115 : 0.09, index === at ? MARK_COLOR : ANCHOR_COLOR[kind])
    anchor.userData.handle = { path, index, role: 'anchor', offset: base } satisfies Handle
    group.add(anchor)
    if (index !== at) return
    for (const role of ['in', 'out'] as const) {
      const h = b[role]
      if (!h) continue
      group.add(lineOf([shift(b.anchor, base), shift(h, base)], MARK_COLOR, 0.36))
      const knob = dot(shift(h, base), 0.065, KNOB_COLOR)
      knob.userData.handle = { path, index, role, offset: base } satisfies Handle
      group.add(knob)
    }
  })
}

function drawTrail(group: THREE.Group, ref: TrackRef, trail: Trail, picked: Picked | null) {
  group.add(tubeOf(trail.line, LINE_COLOR[ref.kind], 0.42))
  for (const line of [trail.line, ...trail.aims]) group.add(lineOf(line, LINE_COLOR[ref.kind], 0.8))
  for (const k of trail.keys) {
    const on = picked?.kind === 'key' && picked.trackId === ref.track.id && sameTime(picked.time, k.time)
    const d = dot(k.position, on ? 0.105 : 0.075, on ? MARK_COLOR : KEY_COLOR[ref.kind])
    d.userData.trailKey = { trackId: ref.track.id, targetId: ref.track.targetId, ...k } satisfies TrailKey
    group.add(d)
  }
}

/** Draws the paths and keyed trails of the given tracks and returns the tracks that have one. */
export function drawTracks(group: THREE.Group, c: Composition, refs: TrackRef[], picked: Picked | null): TrackRef[] {
  clearMeshes(group)
  return refs.filter((ref) => {
    const path = trackPath(ref.track, c.animation.motionPaths)
    if (path?.enabled) drawPath(group, ref.kind, path, picked)
    const trail = keyTrail(c, ref)
    if (trail) drawTrail(group, ref, trail, picked)
    return !!path?.enabled || !!trail
  })
}
