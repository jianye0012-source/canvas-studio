import { useEffect, useRef } from 'react'
import * as THREE from 'three'

import { t } from '../platform/i18n'
import type { DirectorEngine } from './engine'
import type { BezierPoint, Composition, Vec3 } from './model'
import { autoHandles, drawStart, dropRepeats, leadOut, smoothStroke } from './pathDraft'
import { clearMeshes, dot, lineOf } from './pathMeshes'
import { MAX_PENCIL_POINTS, makePath, polyline } from './paths'
import { useTimeline } from './timelineState'
import { attachPath } from './pathBind'
import { pickPathOf } from './picked'

type Drawing = { targetId: string; tool: 'pencil' | 'pen' }

const FINISH = ['Enter', 'Escape']
const UNDO = ['Backspace', 'Delete']

export function PathSketch({ engine, drawing, composition, commit }: { engine: DirectorEngine; drawing: Drawing; composition: Composition; commit: (next: Composition) => void }) {
  const latest = useRef(composition)
  latest.current = composition
  const write = useRef(commit)
  write.current = commit

  useEffect(() => {
    const canvas = engine.canvas
    const preview = new THREE.Group()
    engine.root.add(preview)
    engine.gizmo.controls.enabled = false
    const pencil = drawing.tool === 'pencil'
    const start = drawStart(latest.current, drawing.targetId, useTimeline.getState().time)
    const lead = (points: BezierPoint[]) => (start ? leadOut(points, start.forward) : points)
    const anchors: BezierPoint[] = start && !pencil ? [{ anchor: start.position }] : []
    const stroke: Vec3[] = start && pencil ? [start.position] : []
    let release = () => {}
    const redraw = () => {
      clearMeshes(preview)
      const pts = pencil ? stroke : polyline(makePath(lead(autoHandles(anchors)), 0, 1, '', 'preview'))
      if (pts.length > 1) preview.add(lineOf(pts))
      for (const p of pencil ? stroke.slice(0, 1) : anchors.map((a) => a.anchor)) preview.add(dot(p, 0.07, '#ffffff'))
      engine.invalidate()
    }
    redraw()
    const finish = () => {
      release()
      const points = lead(pencil ? smoothStroke(stroke) : autoHandles(dropRepeats(anchors)))
      useTimeline.getState().set({ drawing: null })
      if (points.length < 2) return
      write.current(attachPath(latest.current, drawing.targetId, null, points, t('d3t.mainCamera'), t('d3t.pathNumbered', t('d3t.drawnPath'), 1)))
      pickPathOf(drawing.targetId)
    }
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return
      const g = engine.pointer.groundPoint(e.clientX, e.clientY)
      if (!g) return
      // the stroke owns this drag: no other canvas handler (selection, camera orbit) may take it
      e.stopImmediatePropagation()
      e.preventDefault()
      engine.controls.enabled = false
      canvas.setPointerCapture(e.pointerId)
      if (pencil) stroke.push(g)
      else anchors.push({ anchor: g })
      redraw()
      const move = (ev: PointerEvent) => {
        const p = engine.pointer.groundPoint(ev.clientX, ev.clientY)
        if (!p) return
        if (pencil) {
          const last = stroke[stroke.length - 1]
          if (stroke.length < MAX_PENCIL_POINTS && (!last || Math.hypot(p.x - last.x, p.z - last.z) >= 0.08)) stroke.push(p)
        } else {
          const a = anchors[anchors.length - 1]
          anchors[anchors.length - 1] = { ...a, out: p, in: { x: 2 * a.anchor.x - p.x, y: p.y, z: 2 * a.anchor.z - p.z }, handleMode: 'symmetric' }
        }
        redraw()
      }
      const up = () => {
        release()
        if (pencil) finish()
      }
      release = () => {
        canvas.removeEventListener('pointermove', move)
        canvas.removeEventListener('pointerup', up)
        engine.controls.enabled = true
        release = () => {}
      }
      canvas.addEventListener('pointermove', move)
      canvas.addEventListener('pointerup', up)
    }
    const dbl = (e: MouseEvent) => {
      e.stopImmediatePropagation()
      finish()
    }
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable="true"]')) return
      if (FINISH.includes(e.key)) finish()
      else if (UNDO.includes(e.key)) {
        if (pencil) stroke.pop()
        else anchors.pop()
        redraw()
      } else return
      e.preventDefault()
      e.stopPropagation()
    }
    canvas.addEventListener('pointerdown', down, true)
    canvas.addEventListener('dblclick', dbl, true)
    document.addEventListener('keydown', key, true)
    return () => {
      release()
      canvas.removeEventListener('pointerdown', down, true)
      canvas.removeEventListener('dblclick', dbl, true)
      document.removeEventListener('keydown', key, true)
      engine.root.remove(preview)
      clearMeshes(preview)
      engine.invalidate()
      engine.controls.enabled = true
      engine.gizmo.controls.enabled = true
    }
  }, [drawing, engine])

  return <div className="d3t-draw-hint">{t(drawing.tool === 'pen' ? 'd3t.penHint' : 'd3t.pencilHint')}</div>
}
