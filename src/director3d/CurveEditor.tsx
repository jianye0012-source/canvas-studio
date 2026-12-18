import { useEffect, useRef, useState } from 'react'

import { t } from '../platform/i18n'
import type { SpeedCurve } from './model'
import { Select } from './panels/fields'
import { useDirector } from './store'
import { SPEED_PRESETS, curveOf, ease, sameTime } from './timeline'
import { useTimeline, type CurveSegment } from './timelineState'
import { keyTimes, setSpeedCurve, tracksOf, type TrackRef } from './trackEdit'

const SIZE = 249
const PAD = 20
const BOX = SIZE - PAD * 2
const PRESETS = Object.keys(SPEED_PRESETS) as SpeedCurve['preset'][]
const LINEAR = curveOf('linear')

const px = (v: number) => PAD + v * BOX
const py = (v: number) => PAD + (1 - v) * BOX
const r2 = (n: number) => Math.round(n * 100) / 100
const clamp01 = (n: number) => Math.min(1, Math.max(0, n))
const text = (c: SpeedCurve) => [c.x1, c.y1, c.x2, c.y2].map(r2).join(', ')

export function parseCurve(s: string): SpeedCurve | null {
  const n = s.split(',').map((v) => Number.parseFloat(v.trim()))
  if (n.length !== 4 || n.some((v) => !Number.isFinite(v))) return null
  return { preset: 'custom', x1: clamp01(n[0]), y1: n[1], x2: clamp01(n[2]), y2: n[3] }
}

export function segmentCurve(ref: TrackRef, prop: CurveSegment['prop'], span: [number, number]): SpeedCurve | undefined {
  const own = ref.track.speedCurveSegments?.find((s) => s.propertyKey === prop && sameTime(s.start, span[0]) && sameTime(s.end, span[1]))?.curve
  return own ?? (ref.track.speedCurveSegments?.length ? undefined : ref.track.speedCurve)
}

export function liveSegment(refs: TrackRef[], seg: CurveSegment, selectedId: string | undefined): TrackRef | null {
  const ref = refs.find((r) => r.track.id === seg.trackId)
  if (!ref || ref.track.targetId !== selectedId) return null
  const times = keyTimes(ref, seg.prop)
  return times.some((k, i) => i > 0 && sameTime(times[i - 1], seg.span[0]) && sameTime(k, seg.span[1])) ? ref : null
}

export function CurveGlyph({ curve = LINEAR }: { curve?: SpeedCurve }) {
  const at = (v: number) => 2.6 + v * 6.8
  return (
    <svg width={12} height={12} viewBox="0 0 12 12" fill="none" aria-hidden>
      <rect x={1.5} y={1.5} width={9} height={9} rx={1.5} stroke="currentColor" strokeWidth={0.9} />
      <path d={`M2.6 9.4C${at(clamp01(curve.x1))} ${12 - at(curve.y1)} ${at(clamp01(curve.x2))} ${12 - at(curve.y2)} 9.4 2.6`} stroke="currentColor" strokeWidth={0.95} strokeLinecap="round" />
    </svg>
  )
}

interface Props { curve: SpeedCurve | undefined; onChange: (c: SpeedCurve, transient?: boolean) => void }

export function CurveEditor({ curve = LINEAR, onChange }: Props) {
  const [draft, setDraft] = useState<string | null>(null)
  const latest = useRef(curve)
  latest.current = curve
  const svg = useRef<SVGSVGElement>(null)
  const drag = (handle: 1 | 2) => (e: React.PointerEvent) => {
    const el = e.currentTarget as SVGElement
    el.setPointerCapture(e.pointerId)
    let moved = false
    const move = (ev: PointerEvent) => {
      const r = svg.current!.getBoundingClientRect()
      const x = r2(clamp01((ev.clientX - r.left - PAD) / BOX))
      const y = r2(1 - (ev.clientY - r.top - PAD) / BOX)
      moved = true
      latest.current = { ...latest.current, preset: 'custom', ...(handle === 1 ? { x1: x, y1: y } : { x2: x, y2: y }) }
      onChange(latest.current, true)
    }
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      if (moved) onChange(latest.current)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
  }
  const cancelled = useRef(false)
  const submit = () => {
    const next = draft === null || cancelled.current ? null : parseCurve(draft)
    if (next) onChange(next)
    setDraft(null)
  }
  const path = Array.from({ length: 61 }, (_, i) => `${i ? 'L' : 'M'}${px(i / 60)},${py(ease(curve, i / 60))}`).join('')
  const handles = [[0, curve.x1, curve.y1], [1, curve.x2, curve.y2]] as const
  return (
    <div className="d3t-curve" onPointerDown={(e) => e.stopPropagation()}>
      <Select<SpeedCurve['preset']> value={curve.preset} options={['custom' as const, ...PRESETS].map((p) => ({ value: p, label: t(`d3t.curve.${p}`) }))}
        onChange={(p) => p !== 'custom' && onChange(curveOf(p))} />
      <svg ref={svg} className="d3t-curve-graph" width={SIZE} height={SIZE} aria-label={t('d3t.curveGraph')}>
        <line x1={PAD} x2={SIZE - PAD} y1={py(1)} y2={py(1)} className="d3t-curve-rule" />
        <line x1={PAD} x2={SIZE - PAD} y1={py(0)} y2={py(0)} className="d3t-curve-rule" />
        {handles.map(([end, x, y], i) => (
          <g key={end}>
            <line x1={px(end)} y1={py(end)} x2={px(x)} y2={py(y)} className="d3t-curve-arm" />
            <line x1={px(end)} y1={py(end)} x2={px(x)} y2={py(y)} className="d3t-curve-hit" onPointerDown={drag(i ? 2 : 1)} />
          </g>
        ))}
        <path d={path} className="d3t-curve-line" />
        {handles.map(([end, x, y], i) => (
          <g key={end} className="d3t-curve-handle" onPointerDown={drag(i ? 2 : 1)}>
            <circle cx={px(x)} cy={py(y)} r={8} />
            <rect x={px(x) - 3} y={py(y) - 3} width={6} height={6} />
          </g>
        ))}
      </svg>
      <label className="d3t-curve-values">
        <CurveGlyph curve={curve} />
        <input
          value={draft ?? text(curve)}
          aria-label={t('d3t.curveValues')}
          title={t('d3t.curveValues')}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={submit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') {
              cancelled.current = true
              useTimeline.getState().set({ curve: null })
            }
          }}
        />
      </label>
    </div>
  )
}

export function SegmentCurvePanel() {
  const seg = useTimeline((s) => s.curve)
  const c = useDirector((s) => s.composition)
  const selectedId = useDirector((s) => s.selected[0])
  const ref = seg && c ? liveSegment(tracksOf(c.animation), seg, selectedId) : null
  useEffect(() => {
    if (seg && !ref) useTimeline.getState().set({ curve: null })
  }, [seg, ref])
  if (!seg || !ref) return null
  const change = (curve: SpeedCurve, transient?: boolean) => {
    const { composition, commit } = useDirector.getState()
    const now = composition && liveSegment(tracksOf(composition.animation), seg, selectedId)
    if (now) commit(setSpeedCurve(composition, now, seg.prop, seg.span, curve), transient)
  }
  return (
    <aside className="d3-right">
      <header className="d3-right-head">{t('d3t.curveTitle')}</header>
      <div className="d3-right-body"><CurveEditor curve={segmentCurve(ref, seg.prop, seg.span)} onChange={change} /></div>
    </aside>
  )
}
