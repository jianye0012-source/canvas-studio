import { useEffect, useRef } from 'react'
import * as THREE from 'three'

import { t } from '../platform/i18n'
import { HELPER_LAYER, type DirectorEngine } from './engine'
import type { BezierPoint, Composition, MotionPath, Vec3 } from './model'
import { MAX_PENCIL_POINTS, bezierPointsOf, makePath, moveHandle, polyline, smoothStroke, splitAt } from './paths'
import { trackPath } from './timeline'
import { useTimeline } from './timelineState'
import { attachPath, patchPath, tracksOf } from './trackEdit'

const COLOR = '#5ddcff'
const v3 = (p: Vec3) => new THREE.Vector3(p.x, p.y, p.z)

function helper<T extends THREE.Object3D>(o: T): T {
  o.layers.set(HELPER_LAYER)
  o.traverse((x) => x.layers.set(HELPER_LAYER))
  o.renderOrder = 10
  return o
}

function lineOf(points: Vec3[], color = COLOR) {
  const material = new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true })
  return helper(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points.map(v3)), material))
}

const dot = (p: Vec3, r: number, color: string) => {
  const m = helper(new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true })))
  m.position.copy(v3(p))
  return m
}

const shift = (p: Vec3, o: Vec3 | undefined): Vec3 => (o ? { x: p.x + o.x, y: p.y + o.y, z: p.z + o.z } : p)

interface Handle { path: MotionPath; index: number; role: 'anchor' | 'in' | 'out'; offset?: Vec3 }

export function PathDrawer({ engine, composition, commit }: { engine: DirectorEngine; composition: Composition; commit: (next: Composition) => void }) {
  const drawing = useTimeline((s) => s.drawing)
  const latest = useRef(composition)
  latest.current = composition
  const layer = useRef(new THREE.Group())

  useEffect(() => {
    const group = layer.current
    group.name = 'MotionPaths'
    engine.root.add(group)
    return () => {
      engine.root.remove(group)
    }
  }, [engine])

  useEffect(() => {
    const group = layer.current
    group.clear()
    const tl = composition.animation
    for (const { track } of tracksOf(tl)) {
      const path = trackPath(track, tl.motionPaths)
      if (!path?.enabled) continue
      const base = path.offset
      group.add(lineOf(polyline(path).map((p) => shift(p, base))))
      bezierPointsOf(path).forEach((b, index) => {
        const anchor = dot(shift(b.anchor, base), 0.07, '#ffffff')
        anchor.userData.handle = { path, index, role: 'anchor', offset: base } satisfies Handle
        group.add(anchor)
        for (const role of ['in', 'out'] as const) {
          const h = b[role]
          if (!h) continue
          group.add(lineOf([shift(b.anchor, base), shift(h, base)], '#7f8a96'))
          const knob = dot(shift(h, base), 0.05, COLOR)
          knob.userData.handle = { path, index, role, offset: base } satisfies Handle
          group.add(knob)
        }
      })
    }
  }, [composition])

  useEffect(() => {
    const canvas = engine.renderer.domElement
    const ray = new THREE.Raycaster()
    ray.layers.set(HELPER_LAYER)
    ray.params.Line = { threshold: 0.08 }
    const pick = (e: MouseEvent) => {
      const r = canvas.getBoundingClientRect()
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), engine.editorCamera)
      return ray.intersectObjects(layer.current.children, false)
    }
    const ground = (e: MouseEvent) => engine.groundPoint(e.clientX, e.clientY)
    const down = (e: PointerEvent) => {
      if (useTimeline.getState().drawing || e.button !== 0) return
      const hit = pick(e).find((h) => h.object.userData.handle)
      if (!hit) return
      e.stopPropagation()
      const handle = hit.object.userData.handle as Handle
      const start = bezierPointsOf(handle.path)[handle.index]
      const y = (handle.role === 'anchor' ? start.anchor : start[handle.role]!).y
      engine.controls.enabled = false
      canvas.setPointerCapture(e.pointerId)
      let next: MotionPath = handle.path
      const move = (ev: PointerEvent) => {
        const g = ground(ev)
        if (!g) return
        const at = { x: g.x - (handle.offset?.x ?? 0), y, z: g.z - (handle.offset?.z ?? 0) }
        const points = [...bezierPointsOf(handle.path)]
        points[handle.index] = moveHandle(points[handle.index], handle.role, at)
        const closed = points.length > 2
          && handle.role === 'anchor'
          && (handle.index === 0 || handle.index === points.length - 1)
          && points[0].anchor.x === points.at(-1)!.anchor.x
          && points[0].anchor.z === points.at(-1)!.anchor.z
        if (closed) {
          const other = handle.index === 0 ? points.length - 1 : 0
          points[other] = moveHandle(points[other], 'anchor', at)
        }
        next = { ...handle.path, bezierPoints: points, points: points.map((p) => p.anchor) }
        hit.object.position.set(g.x, y + (handle.offset?.y ?? 0), g.z)
      }
      const up = () => {
        canvas.removeEventListener('pointermove', move)
        canvas.removeEventListener('pointerup', up)
        engine.controls.enabled = true
        if (next !== handle.path) commit(patchPath(latest.current, next))
      }
      canvas.addEventListener('pointermove', move)
      canvas.addEventListener('pointerup', up)
    }
    const dbl = (e: MouseEvent) => {
      if (useTimeline.getState().drawing) return
      const hit = pick(e).find((h) => h.object instanceof THREE.Line && h.index !== undefined)
      if (!hit) return
      const owner = tracksOf(latest.current.animation)
        .map(({ track }) => trackPath(track, latest.current.animation.motionPaths))
        .find((p) => p && polyline(p).length === (hit.object as THREE.Line).geometry.attributes.position.count)
      if (!owner) return
      const { points } = splitAt(bezierPointsOf(owner), hit.index! / Math.max(1, polyline(owner).length - 1))
      commit(patchPath(latest.current, { ...owner, bezierPoints: points }))
    }
    canvas.addEventListener('pointerdown', down, true)
    canvas.addEventListener('dblclick', dbl)
    return () => {
      canvas.removeEventListener('pointerdown', down, true)
      canvas.removeEventListener('dblclick', dbl)
    }
  }, [engine])

  useEffect(() => {
    if (!drawing) return
    const canvas = engine.renderer.domElement
    const preview = new THREE.Group()
    engine.root.add(preview)
    const anchors: BezierPoint[] = []
    let stroke: Vec3[] = []
    const redraw = () => {
      preview.clear()
      const pts = drawing.tool === 'pencil' ? stroke : polyline(makePath(anchors, 0, 1, '', 'preview'))
      if (pts.length > 1) preview.add(lineOf(pts))
      for (const a of anchors) preview.add(dot(a.anchor, 0.07, '#ffffff'))
    }
    const finish = (points: BezierPoint[]) => {
      useTimeline.getState().set({ drawing: null })
      if (points.length >= 2) commit(attachPath(latest.current, drawing.targetId, null, points, t('d3t.mainCamera'), t(`d3t.draw.${drawing.tool}`)))
    }
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return
      const g = engine.groundPoint(e.clientX, e.clientY)
      if (!g) return
      // the stroke owns this drag: no other canvas handler (selection, camera orbit) may take it
      e.stopImmediatePropagation()
      e.preventDefault()
      engine.controls.enabled = false
      canvas.setPointerCapture(e.pointerId)
      if (drawing.tool === 'pencil') stroke = [g]
      else anchors.push({ anchor: g, handleMode: 'vertex' })
      redraw()
      const move = (ev: PointerEvent) => {
        const p = engine.groundPoint(ev.clientX, ev.clientY)
        if (!p) return
        if (drawing.tool === 'pencil') {
          if (stroke.length < MAX_PENCIL_POINTS) stroke.push(p)
        } else {
          const a = anchors[anchors.length - 1]
          anchors[anchors.length - 1] = { ...a, out: p, in: { x: 2 * a.anchor.x - p.x, y: p.y, z: 2 * a.anchor.z - p.z }, handleMode: 'symmetric' }
        }
        redraw()
      }
      const up = () => {
        canvas.removeEventListener('pointermove', move)
        canvas.removeEventListener('pointerup', up)
        engine.controls.enabled = true
        if (drawing.tool === 'pencil') finish(smoothStroke(stroke))
      }
      canvas.addEventListener('pointermove', move)
      canvas.addEventListener('pointerup', up)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Enter') finish(anchors)
      if (e.key === 'Escape') useTimeline.getState().set({ drawing: null })
    }
    canvas.addEventListener('pointerdown', down, true)
    document.addEventListener('keydown', key, true)
    return () => {
      canvas.removeEventListener('pointerdown', down, true)
      document.removeEventListener('keydown', key, true)
      engine.root.remove(preview)
      engine.controls.enabled = true
    }
  }, [drawing, engine])

  return drawing ? <div className="d3t-draw-hint">{t(drawing.tool === 'pen' ? 'd3t.penHint' : 'd3t.pencilHint')}</div> : null
}
