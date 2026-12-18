import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

import { t } from '../../platform/i18n'
import { FPS } from '../continuation'
import { GAP_MAX, KEYFRAME_TOTAL, keyframeSlots, keyframeSpans, keyframesProblem, keyframeTimes, type Keyframe, type KeyframeSlot } from '../keyframes'
import { kindNode, useReel, type NodeOf } from '../../canvas/store'
import { IconChevron, stroke } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { gatherInputs } from '../generate'
import { shotsAllowed } from '../shots'
import { modelOf } from '../models'
import { effectiveMode } from '../videoModes'
import { moveItem, ShotsChip } from './Shots'
import '../../styles/shots.css'

export const IconKeyframes = ({ size = 16 }: { size?: number }) => stroke(size, (
  <>
    <path d="M2.5 14h15M5 10v4M10 10v4M15 10v4" />
    <rect x="3" y="4" width="4" height="6" rx="1" />
    <rect x="8" y="4" width="4" height="6" rx="1" />
    <rect x="13" y="4" width="4" height="6" rx="1" />
  </>
))

const sec = (v: number) => String(Math.round(v * 10) / 10)
const tenth = (v: number) => Math.round(v * 10) / 10

const asKeyframes = (slots: KeyframeSlot[]): Keyframe[] => slots.map((s) => ({ node: s.node, ...(s.at !== undefined && { at: s.at }), ...(s.prompt && { prompt: s.prompt }) }))

export function placeKeyframe(times: number[], i: number, want: number, total: number): number {
  const lo = i === 0 ? 0 : times[i - 1] + 1
  const hi = i === times.length - 1 ? total : times[i + 1] - 1
  return i === 0 ? 0 : tenth(Math.min(hi, Math.max(lo, want)))
}

function Track({ slots, times, total, landed, onMove }: { slots: KeyframeSlot[]; times: number[]; total: number; landed: number[]; onMove: (i: number, at: number) => void }) {
  const bar = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<number | null>(null)
  const at = (e: PointerEvent) => {
    const r = bar.current!.getBoundingClientRect()
    return ((e.clientX - r.left) / r.width) * total
  }
  const keys = (i: number) => (e: KeyboardEvent) => {
    const step = e.shiftKey ? 1 : 0.1
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      onMove(i, times[i] + (e.key === 'ArrowLeft' ? -step : step))
    }
  }
  const pct = (v: number) => `${(Math.min(total, Math.max(0, v)) / total) * 100}%`
  return (
    <div
      className="cr-kf-track"
      ref={bar}
      onPointerMove={(e) => { if (drag !== null) onMove(drag, at(e)) }}
      onPointerUp={() => setDrag(null)}
      onPointerCancel={() => setDrag(null)}
    >
      <div className="cr-kf-rail" />
      {times[times.length - 1] < total && <div className="cr-kf-tailbar" style={{ left: pct(times[times.length - 1]), right: 0 }} />}
      {slots.map((s, i) => (
        <button
          key={s.node}
          className={`cr-kf-pin${drag === i ? ' is-drag' : ''}`}
          style={{ left: pct(times[i]) }}
          role="slider"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={times[i]}
          aria-label={t('kf.pin', i + 1, sec(times[i]))}
          title={t('kf.pin', i + 1, sec(times[i]))}
          disabled={i === 0}
          onPointerDown={(e) => { if (i) { e.currentTarget.setPointerCapture(e.pointerId); setDrag(i) } }}
          onPointerMove={(e) => { if (drag === i) onMove(i, at(e)) }}
          onKeyDown={keys(i)}
        >
          <img src={s.src} alt="" draggable={false} />
          <span>{sec(landed[i])}s</span>
        </button>
      ))}
    </div>
  )
}

export function VideoPlanChip({ node }: { node: NodeOf<'video'> }) {
  useReel((s) => s.edges)
  const { images, videos, audios } = gatherInputs(node)
  const mode = effectiveMode(node.data.settings.mode, { images: images.length, videos: videos.length, audios: audios.length }, modelOf(node.data.model)?.modes)
  if (mode === 'keyframes') return <KeyframesChip node={node} />
  return shotsAllowed(mode) ? <ShotsChip node={node} /> : null
}

function KeyframesChip({ node }: { node: NodeOf<'video'> }) {
  useReel((s) => s.edges)
  useReel((s) => s.nodes)
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const slots = keyframeSlots(node)
  const total = node.data.settings.duration
  const times = keyframeTimes(slots, total)
  const problem = keyframesProblem(slots.length, times, total)
  const spans = keyframeSpans(times, total)
  const landed = spans.at.map((f) => f / FPS)
  const save = (next: KeyframeSlot[], part: { duration?: number } = {}) => {
    const s = kindNode(node.id, 'video')!.data.settings
    useReel.getState().patch(node.id, { settings: { ...s, ...part, keyframes: asKeyframes(next) } })
  }
  const setAt = (i: number, want: number) => save(slots.map((s, j) => (j === i ? { ...s, at: placeKeyframe(times, i, want, total) } : s)))
  const move = (i: number, to: number) => {
    const moved = moveItem(slots, i, to)
    save(moved.map((s, j) => ({ ...s, at: slots[j].at })))
  }
  const tail = total - times[times.length - 1]
  return (
    <>
      <button ref={ref} className={`cr-chip is-open${problem ? ' cr-chip-warn' : ''}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <IconKeyframes size={14} />{t('kf.chip', slots.length)}
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-mss cr-kf">
        <header className="cr-mss-head">
          <strong>{t('kf.title')}</strong>
          <label className="cr-ms-len">
            {t('kf.total')}
            <input
              type="number"
              min={KEYFRAME_TOTAL.min}
              max={KEYFRAME_TOTAL.max}
              step={0.5}
              value={total}
              onChange={(e) => e.target.value && save(slots, { duration: Math.min(KEYFRAME_TOTAL.max, Math.max(KEYFRAME_TOTAL.min, Number(e.target.value))) })}
            />
            {t('multishot.seconds')}
          </label>
          <button className="cr-kf-spread" onClick={() => save(slots.map((s) => ({ ...s, at: undefined })))}>{t('kf.spread')}</button>
        </header>
        <p className="cr-mss-hint">{t('kf.hint')}</p>
        {slots.length > 0 && <Track slots={slots} times={times} total={total} landed={landed} onMove={setAt} />}
        <ol className="cr-mss-list">
          {slots.map((s, i) => (
            <li key={s.node} className="cr-ms cr-kf-row">
              <div className="cr-ms-top">
                <img className="cr-kf-thumb" src={s.src} alt="" />
                <span className="cr-ms-no" title={s.name}>{i + 1}. {s.name}</span>
                <label className="cr-ms-len">
                  {t('kf.at')}
                  <input
                    type="number"
                    min={0}
                    max={total}
                    step={0.1}
                    disabled={i === 0}
                    value={sec(times[i])}
                    aria-label={`${s.name} ${t('kf.at')}`}
                    onChange={(e) => e.target.value && setAt(i, Number(e.target.value))}
                  />
                  {t('multishot.seconds')}
                </label>
                {Math.abs(landed[i] - times[i]) >= 0.05 && <span className="cr-ms-time">{t('kf.lands', sec(landed[i]))}</span>}
                <button className="cr-flip" title={t('multishot.up')} disabled={i === 0} onClick={() => move(i, i - 1)}><IconChevron size={12} /></button>
                <button title={t('multishot.down')} disabled={i === slots.length - 1} onClick={() => move(i, i + 1)}><IconChevron size={12} /></button>
              </div>
              {(i < slots.length - 1 || tail > 0.5) && (
                <textarea
                  rows={2}
                  value={s.prompt}
                  placeholder={t(i < slots.length - 1 ? 'kf.prompt' : 'kf.promptLast')}
                  aria-label={t(i < slots.length - 1 ? 'kf.prompt' : 'kf.promptLast')}
                  onChange={(e) => save(slots.map((x, j) => (j === i ? { ...x, prompt: e.target.value } : x)))}
                />
              )}
            </li>
          ))}
        </ol>
        {tail > 0.5 && tail <= GAP_MAX && <small className="cr-mss-note">{t('kf.tailNote', sec(tail))}</small>}
        {problem && <small className="cr-mss-error" role="alert">{problem}</small>}
        <small className="cr-mss-note">{t('kf.add')}</small>
      </Popover>
    </>
  )
}
