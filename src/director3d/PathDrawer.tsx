import { useEffect, useRef } from 'react'
import * as THREE from 'three'

import { t } from '../platform/i18n'
import { HELPER_LAYER, type DirectorEngine } from './engine'
import { shownAt } from './keyTrail'
import type { Composition, MotionPath, Vec3 } from './model'
import { patchPath } from './pathBind'
import { extendAt } from './pathDraft'
import { moveAnchor } from './pathKeys'
import { MARK_COLOR, clearMeshes, dot, drawTracks, type Handle, type TrailKey } from './pathMeshes'
import { bezierPointsOf, lineSpot, moveHandle, splitAt } from './paths'
import { PathSketch } from './PathSketch'
import { editing, shownTracks } from './pathView'
import { pickPath } from './picked'
import { useDirector } from './store'
import { useTimeline, type Picked } from './timelineState'
import { setKey, type TrackRef } from './trackEdit'

export function PathDrawer({ engine, composition, commit }: { engine: DirectorEngine; composition: Composition; commit: (next: Composition) => void }) {
  const drawing = useTimeline((s) => s.drawing)
  const picked = useTimeline((s) => s.picked)
  const hidden = useTimeline((s) => s.playing || s.exporting !== null)
  const time = useTimeline((s) => s.time)
  const selected = useDirector((s) => s.selected)
  const latest = useRef(composition)
  latest.current = composition
  const layer = useRef(new THREE.Group())
  const paths = useRef(new THREE.Group())
  const marks = useRef(new THREE.Group())
  const drawn = useRef<TrackRef[]>([])

  useEffect(() => {
    const group = layer.current
    group.name = 'MotionPaths'
    group.add(paths.current, marks.current)
    engine.root.add(group)
    engine.invalidate()
    return () => {
      engine.root.remove(group)
      clearMeshes(paths.current)
      clearMeshes(marks.current)
      engine.invalidate()
    }
  }, [engine])

  useEffect(() => {
    drawn.current = drawTracks(paths.current, composition, shownTracks(composition, selected, picked), picked)
    engine.invalidate()
  }, [engine, composition, picked, selected])

  useEffect(() => {
    clearMeshes(marks.current)
    for (const ref of drawn.current) {
      const at = shownAt(composition, ref, time)
      if (at) marks.current.add(dot(at, 0.105, MARK_COLOR))
    }
    engine.invalidate()
  }, [engine, composition, picked, selected, time])

  useEffect(() => {
    layer.current.visible = !hidden
    engine.invalidate()
  }, [engine, hidden])

  useEffect(() => {
    const canvas = engine.canvas
    const ray = new THREE.Raycaster()
    ray.layers.set(HELPER_LAYER)
    let before2: (Picked | null)[] = [null, null]
    const aim = (e: MouseEvent) => ray.setFromCamera(engine.pointer.ndc(e.clientX, e.clientY), engine.editorCamera)
    const pick = (e: MouseEvent) => {
      aim(e)
      ray.params.Line = { threshold: Math.max(0.08, engine.editorCamera.position.distanceTo(engine.controls.target) * 0.012) }
      return ray.intersectObjects(paths.current.children, false)
    }
    const planeAt = (e: MouseEvent, y: number): Vec3 | null => {
      aim(e)
      const local = ray.ray.clone().applyMatrix4(engine.root.matrixWorld.clone().invert())
      const hit = local.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), new THREE.Vector3())
      return hit && { x: hit.x, y, z: hit.z }
    }
    const extension = (e: MouseEvent): Handle | null => {
      const sel = useTimeline.getState().picked
      if (sel?.kind !== 'point') return null
      const path = latest.current.animation.motionPaths.find((p) => p.id === sel.pathId)
      const end = path && bezierPointsOf(path)[sel.index]
      if (!path || !end) return null
      const o = path.offset ?? { x: 0, y: 0, z: 0 }
      const g = planeAt(e, end.anchor.y + o.y)
      const grown = g && extendAt(bezierPointsOf(path), sel.index, { x: g.x - o.x, y: end.anchor.y, z: g.z - o.z })
      return grown ? { path: { ...path, bezierPoints: grown.points, points: grown.points.map((p) => p.anchor) }, index: grown.index, role: 'anchor', offset: path.offset } : null
    }
    const dragKey = (e: PointerEvent, key: TrailKey, ball: THREE.Object3D) => {
      const before = latest.current
      const from = { x: e.clientX, y: e.clientY }
      let next: Composition | null = null
      const move = (ev: PointerEvent) => {
        const g = (next || Math.hypot(ev.clientX - from.x, ev.clientY - from.y) > 4) && planeAt(ev, key.position.y)
        if (!g) return
        next = setKey(before, key.targetId, ['position'], key.time, t('d3t.mainCamera'), { position: g })
        ball.position.set(g.x, g.y, g.z)
        engine.invalidate()
      }
      const up = () => {
        canvas.removeEventListener('pointermove', move)
        canvas.removeEventListener('pointerup', up)
        engine.controls.enabled = true
        if (next) return commit(next)
        useDirector.getState().select([key.targetId])
        useDirector.setState({ tab: 'motion' })
        useTimeline.getState().set({ picked: { kind: 'key', trackId: key.trackId, prop: 'position', time: key.time }, time: key.time, playing: false })
      }
      engine.controls.enabled = false
      canvas.setPointerCapture(e.pointerId)
      canvas.addEventListener('pointermove', move)
      canvas.addEventListener('pointerup', up)
    }
    const down = (e: PointerEvent) => {
      before2 = [before2[1], useTimeline.getState().picked]
      if (useTimeline.getState().drawing || e.button !== 0 || engine.gizmo.controls.axis || useDirector.getState().view === 'camera') return
      const hits = pick(e)
      const hit = hits.find((h) => h.object.userData.handle) ?? hits.find((h) => h.object.userData.trailKey) ?? hits.find((h) => h.object.userData.pathId)
      const grown = hit ? null : extension(e)
      if (!hit && !grown) return
      // a click on a path is ours: the engine would otherwise read it as a click on empty space and clear the selection
      e.stopImmediatePropagation()
      if (hit?.object.userData.trailKey) return dragKey(e, hit.object.userData.trailKey, hit.object)
      const handle = grown ?? (hit!.object.userData.handle as Handle | undefined)
      const from = { x: e.clientX, y: e.clientY }
      const before = latest.current
      let moved = false
      let next: MotionPath | null = grown?.path ?? null
      if (grown) useDirector.getState().commit(patchPath(before, grown.path), true)
      engine.controls.enabled = false
      canvas.setPointerCapture(e.pointerId)
      const move = (ev: PointerEvent) => {
        moved ||= Math.hypot(ev.clientX - from.x, ev.clientY - from.y) > 4
        if (!moved || !handle) return
        const start = bezierPointsOf(handle.path)[handle.index]
        const y = (handle.role === 'anchor' ? start.anchor : start[handle.role]!).y
        const g = planeAt(ev, y + (handle.offset?.y ?? 0))
        if (!g) return
        const at = { x: g.x - (handle.offset?.x ?? 0), y, z: g.z - (handle.offset?.z ?? 0) }
        const old = bezierPointsOf(handle.path)
        const points = handle.role === 'anchor' ? moveAnchor(old, handle.index, at) : old.map((p, i) => (i === handle.index ? moveHandle(p, handle.role, at) : p))
        next = { ...handle.path, bezierPoints: points, points: points.map((p) => p.anchor) }
        if (grown) useDirector.getState().commit(patchPath(before, next), true)
        else hit!.object.position.set(g.x, g.y, g.z)
        engine.invalidate()
      }
      const up = () => {
        canvas.removeEventListener('pointermove', move)
        canvas.removeEventListener('pointerup', up)
        engine.controls.enabled = true
        if (next) commit(patchPath(before, next))
        if (grown) pickPath(grown.path.id, grown.index)
        else if (!moved) pickPath(handle?.path.id ?? hit!.object.userData.pathId, handle?.index)
      }
      canvas.addEventListener('pointermove', move)
      canvas.addEventListener('pointerup', up)
    }
    const dbl = (e: MouseEvent) => {
      if (useTimeline.getState().drawing || useDirector.getState().view === 'camera') return
      const hit = pick(e).find((h) => h.object.userData.pathId && h.index !== undefined)
      const owner = hit && latest.current.animation.motionPaths.find((p) => p.id === hit.object.userData.pathId)
      // the two clicks before a double-click have already picked the path: only a path that was being edited before them takes a new point
      if (!owner || !editing(before2[0], owner.id)) return
      const points = bezierPointsOf(owner)
      const spot = lineSpot(points, hit.index!)
      const split = splitAt(points, spot.segment, spot.t)
      commit(patchPath(latest.current, { ...owner, bezierPoints: split.points }))
      pickPath(owner.id, split.index)
    }
    canvas.addEventListener('pointerdown', down, true)
    canvas.addEventListener('dblclick', dbl)
    return () => {
      canvas.removeEventListener('pointerdown', down, true)
      canvas.removeEventListener('dblclick', dbl)
    }
  }, [engine])

  return drawing ? <PathSketch engine={engine} drawing={drawing} composition={composition} commit={commit} /> : null
}
