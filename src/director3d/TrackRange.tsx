import { t } from '../platform/i18n'
import type { CharacterTrack, Composition, PropTrack } from './model'
import { useTimeline } from './timelineState'
import { replaceTrack, withTimeline, type TrackRef } from './trackEdit'

type Span = [number, number]

const MIN_SPAN = 0.1

export function keySpan(ref: TrackRef): Span | null {
  const tr = ref.track as CharacterTrack & PropTrack
  const times = (ref.kind === 'character' ? [...tr.transformKeyframes, ...tr.poseKeyframes] : tr.keyframes).map((k) => k.time)
  return times.length ? [Math.min(...times), Math.max(...times)] : null
}

const remap = (from: Span, to: Span, duration: number) => (time: number) => {
  const k = from[1] - from[0] > 0.001 ? (time - from[0]) / (from[1] - from[0]) : 0
  return Math.min(duration, Math.max(0, Math.round((to[0] + k * (to[1] - to[0])) * 1000) / 1000))
}

export function rescaleTrack(c: Composition, ref: TrackRef, from: Span, to: Span): Composition {
  const map = remap(from, to, c.animation.duration)
  const tr = ref.track as CharacterTrack & PropTrack
  const keys = <K extends { time: number }>(list: K[]) => list.map((k) => ({ ...k, time: map(k.time) })).sort((a, b) => a.time - b.time)
  const segments = tr.speedCurveSegments?.flatMap((s) => (map(s.end) > map(s.start) + 0.001 ? [{ ...s, start: map(s.start), end: map(s.end) }] : []))
  const own = tr.motionPathStart !== undefined && tr.motionPathEnd !== undefined && map(tr.motionPathEnd) > map(tr.motionPathStart) + 0.001
  const paths = c.animation.motionPaths.map((p) => (p.id === tr.motionPathId && map(p.end) > map(p.start) + 0.001 ? { ...p, start: map(p.start), end: map(p.end) } : p))
  return replaceTrack(withTimeline(c, { motionPaths: paths }), ref.kind, {
    ...tr,
    ...(ref.kind === 'character' ? { transformKeyframes: keys(tr.transformKeyframes), poseKeyframes: keys(tr.poseKeyframes) } : { keyframes: keys(tr.keyframes) }),
    speedCurveSegments: segments?.length ? segments : undefined,
    ...(own ? { motionPathStart: map(tr.motionPathStart!), motionPathEnd: map(tr.motionPathEnd!) } : null),
  })
}

interface Props {
  composition: Composition
  track: TrackRef
  pps: number
  commit: (next: Composition, transient?: boolean) => void
}

export function TrackRange({ composition: c, track: ref, pps, commit }: Props) {
  const span = keySpan(ref)
  if (!span) return null
  const resizable = span[1] - span[0] > 0.001
  const [from, to] = span.map((s) => Math.min(s, c.animation.duration) * pps)

  const drag = (edge: 0 | 1) => (e: React.PointerEvent) => {
    e.stopPropagation()
    const el = e.currentTarget as HTMLElement
    el.setPointerCapture(e.pointerId)
    const x0 = e.clientX
    let range: Span = span
    const duration = c.animation.duration
    const move = (ev: PointerEvent) => {
      if (range === span && Math.abs(ev.clientX - x0) < 2) return
      const at = Math.round((span[edge] + (ev.clientX - x0) / pps) * 100) / 100
      const next: Span = edge ? [span[0], Math.min(duration, Math.max(at, span[0] + MIN_SPAN))] : [Math.max(0, Math.min(at, span[1] - MIN_SPAN)), span[1]]
      if (next[0] === range[0] && next[1] === range[1]) return
      range = next
      commit(rescaleTrack(c, ref, span, range), true)
    }
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      if (range === span) return
      commit(rescaleTrack(c, ref, span, range))
      const { picked, set } = useTimeline.getState()
      if (picked?.kind === 'key' && picked.trackId === ref.track.id) set({ picked: { ...picked, time: remap(span, range, duration)(picked.time) } })
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
  }

  return (
    <>
      <div className="d3t-bar" style={{ left: from, width: Math.max(2, to - from) }} />
      {resizable && <span className="d3t-bar-edge" style={{ left: from - 12 }} onPointerDown={drag(0)} title={t('d3t.rangeEdge')} />}
      {resizable && <span className="d3t-bar-edge" style={{ left: to + 7 }} onPointerDown={drag(1)} title={t('d3t.rangeEdge')} />}
    </>
  )
}
