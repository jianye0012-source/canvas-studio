import { useEffect, useState, type CSSProperties, type PointerEvent } from 'react'

import { t } from '../platform/i18n'
import { IconMinus, IconPlus } from '../ui/icons'
import { useEdit } from './editStore'
import { outputSize } from './export'
import { baseRect, clampScale, matrix, matrixOf } from './layout'
import { covers, mainClips, round, setSpeed, setTransition, patchClip, MIN_CLIP, SCALE_MAX, SCALE_MIN, TRANSITIONS, type Clip, type TransitionType } from './model'
import { filmstrip, sourceUrl } from './sources'

const VISIBLE_TRANSITIONS = TRANSITIONS.filter((x) => x !== 'dissolve')
const tenth = (v: number) => Math.round(v * 10) / 10
const MIN_RATE = 0.1
const MAX_RATE = 10

interface NumberFieldProps { label: string; value: number; step: number; min: number; max: number; suffix?: string; onChange: (v: number) => void }

export function NumberField({ label, value, step, min, max, suffix, onChange }: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const apply = (raw: string) => {
    const v = parseFloat(raw)
    if (Number.isFinite(v)) onChange(Math.max(min, Math.min(max, v)))
    setDraft(null)
  }
  return (
    <label className="cr-tl-field">
      <span>{label}</span>
      <div className="cr-tl-stepper">
        <button title={t('edit.decrease')} onClick={() => onChange(Math.max(min, round(value - step)))}><IconMinus size={12} /></button>
        <input
          value={draft ?? `${round(value)}${suffix ?? ''}`}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={(e) => apply(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && apply(e.currentTarget.value)}
        />
        <button title={t('edit.increase')} onClick={() => onChange(Math.min(max, round(value + step)))}><IconPlus size={12} /></button>
      </div>
    </label>
  )
}

interface TimelineSliderProps { label: string; value: number; min: number; max: number; step: number; unit?: string; onChange: (v: number) => void }

export function TimelineSlider({ label, value, min, max, step, onChange, unit = '' }: TimelineSliderProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const clamp = (v: number) => Math.max(min, Math.min(max, Math.round(v / step) * step))
  const at = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    onChange(tenth(clamp(min + ((e.clientX - r.left) / r.width) * (max - min))))
  }
  const apply = (raw: string) => {
    const v = parseFloat(raw)
    if (Number.isFinite(v)) onChange(tenth(clamp(v)))
    setDraft(null)
  }
  return (
    <div
      className="cr-tl-slide"
      onPointerDown={(e) => { if (e.target instanceof HTMLInputElement) return; e.currentTarget.setPointerCapture(e.pointerId); at(e) }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && at(e)}
    >
      <i style={{ width: `${((Math.max(min, Math.min(max, value)) - min) / (max - min)) * 100}%` }} />
      <span>{label}</span>
      <input
        role="spinbutton"
        aria-label={`${label} ${unit.trim()}`}
        value={draft ?? String(tenth(value))}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={(e) => apply(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && apply(e.currentTarget.value)}
      />
      {unit && <em>{unit.trim()}</em>}
    </div>
  )
}

function SizeEditor({ clip }: { clip: Clip }) {
  const { tl, commit } = useEdit()
  const [ow, oh] = outputSize(tl, 1080)
  const [[s, , x], [, , y]] = matrixOf(clip)
  const b = baseRect(clip, ow, oh, covers(tl))
  const set = (data: Partial<Clip>) => commit(patchClip(tl, clip.id, data), `size:${clip.id}:${Object.keys(data).join()}`)
  const zoom = (pct: number) => {
    const n = clampScale(pct / 100)
    const cx = b.left + b.width / 2
    const cy = b.top + b.height / 2
    set({ transform: matrix(n, x + cx * (s - n), y + cy * (s - n)) })
  }
  return (
    <>
      <h4>{t('edit.adjustSize')}</h4>
      <TimelineSlider label={t('edit.scale')} value={Math.round(s * 100)} step={1} min={SCALE_MIN * 100} max={SCALE_MAX * 100} unit="%" onChange={zoom} />
      <TimelineSlider label="X" value={Math.round(x)} step={1} min={-ow} max={ow} unit="px" onChange={(v) => set({ transform: matrix(s, v, y) })} />
      <TimelineSlider label="Y" value={Math.round(y)} step={1} min={-oh} max={oh} unit="px" onChange={(v) => set({ transform: matrix(s, x, v) })} />
      <div className="cr-tl-field">
        <span>{t('edit.mask')}</span>
        <div className="cr-opt-row">
          <button className={clip.maskShape ? '' : 'is-active'} onClick={() => set({ maskShape: undefined })}>{t('edit.maskNone')}</button>
          <button className={clip.maskShape === 'circle' ? 'is-active' : ''} onClick={() => set({ maskShape: 'circle' })}>{t('edit.maskCircle')}</button>
        </div>
      </div>
      <div className="cr-tl-actions"><button disabled={!clip.transform && !clip.maskShape} onClick={() => set({ transform: undefined, maskShape: undefined })}>{t('edit.resetSize')}</button></div>
    </>
  )
}

export function ClipPanel() {
  const { tl, selected, commit } = useEdit()
  const clip = tl.clips.find((c) => c.id === selected[0])
  if (!clip) return <div className="cr-side-empty">{t('edit.pickClip')}</div>
  const speed = clip.speed ?? 1
  const span = clip.duration * speed
  const fastest = Math.max(1, Math.min(MAX_RATE, span / MIN_CLIP))
  const retime = (v: number) => commit(setSpeed(tl, clip.id, v), `speed:${clip.id}`)
  return (
    <div className="cr-tl-panel-body">
      <h4>{t('edit.speed')}</h4>
      <TimelineSlider label={t('edit.rate')} value={speed} step={0.1} min={MIN_RATE} max={fastest} unit="x" onChange={retime} />
      <TimelineSlider label={t('edit.duration')} value={clip.duration} step={0.1} min={span / fastest} max={span / MIN_RATE} unit="s" onChange={(v) => retime(span / v)} />
      <h4>{t('edit.volume')}</h4>
      <TimelineSlider label={t('edit.gain')} value={clip.decibel ?? 0} min={-60} max={20} step={0.5} unit=" dB" onChange={(v) => commit(patchClip(tl, clip.id, { decibel: v }), `gain:${clip.id}`)} />
      {clip.type === 'audio' && (['fadeIn', 'fadeOut'] as const).map((side) => (
        <TimelineSlider
          key={side} label={t(`edit.${side}`)} value={clip[side] ?? 0} min={0} max={clip.duration} step={0.1} unit="s"
          onChange={(v) => commit(patchClip(tl, clip.id, { [side]: v || undefined }), `${side}:${clip.id}`)}
        />
      ))}
      {clip.type === 'video' && <SizeEditor clip={clip} />}
    </div>
  )
}

function useFrame(clip: Clip, edge: 'start' | 'end') {
  const [src, setSrc] = useState('')
  useEffect(() => {
    const url = sourceUrl(clip.sourceNodeId)
    const at = edge === 'start' ? clip.sourceOffset : clip.sourceOffset + clip.duration * (clip.speed ?? 1)
    if (url) void filmstrip(url).then((s) => setSrc(s.frames[Math.min(s.frames.length - 1, Math.round(at / s.step))] ?? ''))
  }, [clip.sourceNodeId, clip.sourceOffset, clip.duration, clip.speed, edge])
  return src
}

function TransitionPreview({ from, to, type, duration }: { from: Clip; to: Clip; type: TransitionType; duration: number }) {
  const a = useFrame(from, 'end')
  const b = useFrame(to, 'start')
  return (
    <div className={`cr-tl-tr-preview is-${type}`} style={{ '--d': `${duration + 2}s` } as CSSProperties}>
      <i style={{ backgroundImage: a && `url(${a})` }} />
      <i style={{ backgroundImage: b && `url(${b})` }} />
    </div>
  )
}

export function TransitionLibrary() {
  const { tl, time, selected, selectedCut, commit, selectCut, seek, notify } = useEdit()
  const main = mainClips(tl)
  const active = main.find((c) => c.id === selectedCut)?.transitionIn?.type
  const pick = (type: TransitionType) => {
    const chosen = selected.length === 1 ? tl.clips.find((c) => c.id === selected[0]) : undefined
    if (selected.length > 1 || chosen?.type === 'audio') return notify(t('edit.pickVideoClip'))
    const last = main[main.length - 1]
    const under = main.find((c) => c.startTime <= time && time < c.startTime + c.duration) ?? (last && time === last.startTime + last.duration ? last : undefined)
    const from = main.find((c) => c.id === selectedCut) ?? chosen ?? under
    if (!from) return notify(t('edit.pickVideoClip'))
    const index = main.indexOf(from)
    if (index < 0) return notify(t('edit.pickMainClip'))
    const clip = main[Math.max(index, 1)]
    if (!clip) return notify(t('edit.noNext'))
    const max = Math.min(10, main[main.indexOf(clip) - 1].duration * 2, clip.duration * 2)
    commit(setTransition(tl, [clip.id], { type, duration: clip.transitionIn?.duration ?? Math.min(2, max) }))
    selectCut(clip.id)
    seek(clip.startTime)
  }
  return (
    <div className="cr-tl-panel-body">
      <h4>{t('edit.basicTransitions')}</h4>
      <div className="cr-tl-transitions">
        {VISIBLE_TRANSITIONS.map((type) => (
          <button key={type} className={active === type ? 'is-active' : ''} aria-pressed={active === type} onClick={() => pick(type)}>
            <span className={`cr-tl-tr-swatch is-${type}`} />
            {t(`edit.transition.${type}`)}
          </button>
        ))}
      </div>
    </div>
  )
}

export function TransitionPanel() {
  const { tl, selectedCut, commit } = useEdit()
  const main = mainClips(tl)
  const index = main.findIndex((c) => c.id === selectedCut)
  const clip = index > 0 ? main[index] : null
  const current = clip?.transitionIn
  return (
    <div className="cr-tl-panel-body">
      <div className="cr-tl-field"><span>{t('edit.transitionName')}</span><b>{current ? t(`edit.transition.${current.type}`) : t('edit.noTransition')}</b></div>
      {clip && current ? (
        <>
          <NumberField
            label={t('edit.duration')}
            value={current.duration}
            step={0.1}
            min={0.2}
            max={Math.min(10, main[index - 1].duration * 2, clip.duration * 2)}
            suffix="s"
            onChange={(v) => commit(setTransition(tl, [clip.id], { ...current, duration: v }))}
          />
          <TransitionPreview key={`${current.type}:${current.duration}`} from={main[index - 1]} to={clip} type={current.type} duration={current.duration} />
        </>
      ) : <div className="cr-tl-field"><span>{t('edit.duration')}</span><b>-</b></div>}
      <span className="cr-gen-fill" />
      <div className="cr-tl-actions is-end">
        <button disabled={!current} onClick={() => clip && commit(setTransition(tl, [clip.id], undefined))}>{t('home.delete')}</button>
      </div>
    </div>
  )
}
