import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../../platform/i18n'
import { OPENING_SECONDS } from '../opening'
import { useOpening } from '../store'
import { useEscape } from '../../ui/escape'
import { IconBack, IconPause, IconPlay } from '../../ui/icons'
import { useThumbs } from './FrameTrack'

export const clock =(s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.round(s) % 60).padStart(2, '0')}`

export function BlendModal({ point, start, onClose }: { point: number; start: number; onClose: () => void }) {
  const { video, duration } = useOpening()
  const thumbs = useThumbs(video, 15)
  const ref = useRef<HTMLVideoElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; from: number } | null>(null)
  const [at, setAt] = useState(start)
  const [playing, setPlaying] = useState(false)
  const movable = duration >= OPENING_SECONDS + 0.5
  const bounds = [Math.max(0, point - OPENING_SECONDS + 0.5), Math.min(Math.max(0, duration - OPENING_SECONDS), point - 0.5)]
  const [lo, hi] = [Math.min(...bounds), Math.max(...bounds)]
  const end = Math.min(duration, at + OPENING_SECONDS)
  const pct = (s: number) => (duration > 0 ? (s / duration) * 100 : 0)
  useEscape(onClose)
  useEffect(() => {
    if (!playing && ref.current) ref.current.currentTime = at
  }, [at, playing])
  const play = () => {
    const v = ref.current!
    if (playing) return v.pause()
    v.currentTime = at
    void v.play()
  }
  const close = () => {
    useOpening.setState({ segment: at })
    onClose()
  }
  return createPortal(
    <div className="cr-op-blend" role="dialog" aria-modal="true" onPointerDown={(e) => e.stopPropagation()}>
      <button className="cr-op-corner is-left" aria-label={t('op.back')} onClick={close}><IconBack size={18} /></button>
      <div className="cr-op-blend-body">
        <div className="cr-op-keyframe-head">
          <h1>{t('op.blendPositionModalTitle')}</h1>
          <p>{t('op.blendPositionModalSubtitle')}</p>
        </div>
        <div className="cr-op-blend-video">
          <video
            ref={ref}
            src={video}
            muted
            playsInline
            preload="auto"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onTimeUpdate={(e) => { if (playing && e.currentTarget.currentTime >= end) e.currentTarget.pause() }}
          />
        </div>
        <div className="cr-op-blend-bar">
          <button
            aria-label={t(playing ? 'op.blendPreviewPause' : 'op.blendPreviewPlay')}
            title={t(playing ? 'op.blendPreviewPause' : 'op.blendPreviewPlay')}
            onClick={play}
          >
            {playing ? <IconPause size={24} /> : <IconPlay size={24} />}
          </button>
          <div
            ref={track}
            className={`cr-op-blend-track${movable ? '' : ' is-fixed'}`}
            role="slider"
            aria-label={t('op.blendPositionLabel')}
            aria-valuemin={0}
            aria-valuemax={Math.round(Math.max(0, duration - OPENING_SECONDS))}
            aria-valuenow={Math.round(at)}
            tabIndex={0}
            onPointerDown={(e) => {
              if (!movable) return
              ref.current?.pause()
              e.currentTarget.setPointerCapture(e.pointerId)
              drag.current = { x: e.clientX, from: at }
            }}
            onPointerMove={(e) => {
              const d = drag.current
              if (!d) return
              const w = track.current!.getBoundingClientRect().width
              setAt(Math.min(hi, Math.max(lo, d.from + ((e.clientX - d.x) / w) * duration)))
            }}
            onPointerUp={() => { drag.current = null }}
          >
            <div className="cr-op-blend-thumbs">{Array.from({ length: 15 }, (_, i) => thumbs[i] ? <img key={i} src={thumbs[i]} alt="" draggable={false} /> : <span key={i} />)}</div>
            <div className="cr-op-blend-window" style={{ left: `${pct(at)}%`, width: `${pct(end) - pct(at)}%` }} />
            <div className="cr-op-blend-point" title={t('op.blendFramePointTip')} style={{ left: `${pct(point)}%` }} />
          </div>
          <span className="cr-op-blend-time">{clock(at)}-{clock(end)}</span>
        </div>
        <p className="cr-op-lead">{t('op.blendPositionHint')}</p>
        <button className="cr-op-primary" onClick={close}>{t('ask.ok')}</button>
      </div>
    </div>,
    document.body,
  )
}
