import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'

import { captureFrame, type FrameAt } from '../tools/video/frames'
import { t } from '../platform/i18n'
import { sizeOf } from '../canvas/mediaSize'
import { nodeById } from '../canvas/store'
import { isViewUrl, previewUrl } from '../canvas/thumbs'
import { IconPause, IconPlay, IconSound, IconSoundOff } from '../ui/icons'
import { attempt, toast } from '../ui/Toast'
import { Menu } from '../tools/ui/Bar'
import { IconCapture } from '../tools/ui/icons'

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function usePlayhead(media: RefObject<HTMLMediaElement | null>, playing: boolean) {
  const [time, setTime] = useState(0)
  useEffect(() => {
    if (!playing) return
    let frame = requestAnimationFrame(function tick() {
      setTime(media.current?.currentTime ?? 0)
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [media, playing])
  return [time, setTime] as const
}

const POSTER_PX = 512

/**
 * A video node shows a still of its first frame and holds a media element only while it is selected, under the pointer or playing:
 * every loading media element keeps one of the browser's six connections to ComfyUI, and a canvas full of them leaves none for
 * new results and job polls.
 */
export function VideoPlayer({ id, src, selected, onMeta, bar = true }: { id: string; src: string; selected: boolean; onMeta: (w: number, h: number) => void; bar?: boolean }) {
  const video = useRef<HTMLVideoElement>(null)
  const [hover, setHover] = useState(false)
  const [wanted, setWanted] = useState(false)
  const [playing, setPlaying] = useState(false)
  const live = selected || hover || playing || wanted || !isViewUrl(src)
  const [time, setTime] = usePlayhead(video, playing)
  const [length, setLength] = useState(0)
  const [volume, setVolume] = useState(50)
  const [pop, setPop] = useState<'volume' | 'capture' | null>(null)
  const scrubbing = useRef(false)
  useEffect(() => { if (video.current) video.current.volume = volume / 100 }, [volume, live])
  useEffect(() => {
    if (live) return
    setTime(0)
    let on = true
    void sizeOf(src).then((size) => { if (on && size) onMeta(...size) })
    return () => { on = false }
  }, [live, src])
  useEffect(() => {
    if (!wanted || !video.current) return
    void video.current.play().catch(() => {})
    setWanted(false)
  }, [wanted, live])

  const toggle = () => {
    const v = video.current
    if (!v) return setWanted(true)
    if (v.paused) void v.play()
    else v.pause()
  }
  const seek = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const at = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * length
    if (video.current) video.current.currentTime = at
    setTime(at)
  }
  const frame = (at: FrameAt) => attempt(captureFrame(nodeById(id)!, src, at, video.current?.currentTime ?? 0).then((name) => toast(t('p2av.captured', name))))
  const share = length ? (time / length) * 100 : 0
  return (
    <div className="cr-vhold" onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}>
      {live
        ? (
          <video
            ref={video}
            className="cr-media"
            src={src}
            playsInline
            preload="metadata"
            poster={isViewUrl(src) ? previewUrl(src, POSTER_PX, 1) : undefined}
            onLoadedMetadata={(e) => { onMeta(e.currentTarget.videoWidth, e.currentTarget.videoHeight); setLength(e.currentTarget.duration) }}
            onTimeUpdate={(e) => !playing && setTime(e.currentTarget.currentTime)}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
          />
        )
        : <img className="cr-media" src={previewUrl(src, POSTER_PX, 1)} loading="lazy" decoding="async" draggable={false} />}
      {bar && <div className={`cr-vbar nodrag nopan nowheel${playing ? ' is-playing' : ''}`} onPointerLeave={() => setPop(null)}>
        <button className="cr-vbar-play" title={playing ? t('tb.pause') : t('tb.play')} onClick={toggle}>{playing ? <IconPause size={14} /> : <IconPlay size={14} />}</button>
        <span>{clock(time)}</span>
        <div
          className="cr-vbar-track"
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); scrubbing.current = true; seek(e) }}
          onPointerMove={(e) => scrubbing.current && seek(e)}
          onPointerUp={() => { scrubbing.current = false }}
        >
          <i style={{ width: `${share}%` }} />
          <b style={{ left: `${share}%` }} />
        </div>
        <span>{length ? clock(length) : ''}</span>
        <div className="cr-vbar-slot">
          <button className="cr-vbar-icon" title={t('tb.volume')} onClick={() => setPop(pop === 'volume' ? null : 'volume')}>{volume ? <IconSound /> : <IconSoundOff />}</button>
          {pop === 'volume' && (
            <div className="cr-tb-menu is-up cr-vbar-volume">
              <input type="range" min={0} max={100} value={volume} onChange={(e) => setVolume(Number(e.target.value))} />
              <span>{volume}</span>
            </div>
          )}
        </div>
        <div className="cr-vbar-slot">
          <button className="cr-vbar-icon" title={t('tb.frame.current')} onClick={() => setPop(pop === 'capture' ? null : 'capture')}><IconCapture /></button>
          {pop === 'capture' && (
            <div className="is-up-wrap">
              <Menu close={() => setPop(null)} items={(['current', 'first', 'last'] as const).map((at) => ({ label: t(`tb.frame.${at}`), act: () => frame(at) }))} />
            </div>
          )}
        </div>
      </div>}
    </div>
  )
}
