import { useEffect, useRef } from 'react'

import { useReel } from '../canvas/store'
import { loadFonts, useFonts } from '../fonts/library'
import { useEdit } from './editStore'
import { outputSize } from './export'
import { fitRect, maskRect, matrixOf } from './layout'
import { covers, dbToGain, endOf, fadesOf, heardUntil, mainTrack, speedOf, videoEnd, type Clip, type Timeline } from './model'
import { motionAt } from './motion'
import { sourceUrl } from './sources'
import { activeTexts, drawText, shownTexts, wordAt } from './text'
import { Transform } from './Transform'

const DRIFT_PLAYING = 0.25
const DRIFT_PAUSED = 0.04

function windowOf(tl: Timeline, c: Clip): [number, number] {
  if (c.type !== 'video' || c.zIndex !== mainTrack(tl)) return [c.startTime, endOf(c)]
  const [before, after] = fadesOf(tl, c)
  return [c.startTime - before, endOf(c) + after]
}

function volumeOf(tl: Timeline, c: Clip): number {
  if (c.type === 'video') {
    if (c.embedAudioMuted || tl.videoAudioMutedPerTrack[c.zIndex] || tl.videoTrackHiddenPerTrack[c.zIndex]) return 0
    return tl.videoAudioVolume * dbToGain(c.decibel)
  }
  const track = c.zIndex - tl.videoTrackCount
  if (tl.audioTrackMutedPerTrack[track] || tl.audioTrackHiddenPerTrack[track]) return 0
  return tl.audioTrackVolume * dbToGain(c.decibel)
}

function fadeOf(tl: Timeline, c: Clip, time: number): number {
  if (time < c.startTime || time >= endOf(c)) return 0
  if (c.type === 'video' && c.zIndex !== mainTrack(tl)) return 1
  const [fadeIn, fadeOut] = fadesOf(tl, c)
  const end = c.type === 'audio' ? heardUntil(tl, c) : endOf(c)
  return (fadeIn ? Math.min(1, (time - c.startTime) / fadeIn) : 1) * (fadeOut ? Math.max(0, Math.min(1, (end - time) / fadeOut)) : 1)
}

export function Preview() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const pool = useRef(new Map<string, { el: HTMLMediaElement; gain: GainNode; url: string }>())
  const tl = useEdit((s) => s.tl)
  const [ow, oh] = outputSize(tl, 1080)
  const families = [...new Set(shownTexts(tl).map((x) => x.style.fontFamily))].join('\n')

  useEffect(() => { void loadFonts(families.split('\n')) }, [families])

  useEffect(() => {
    const els = pool.current
    const audio = new AudioContext()
    let raf = 0
    let last = performance.now()
    let dirty = true
    let size = ''
    const touch = () => { dirty = true }
    const unsub = useEdit.subscribe((s, p) => { if (s.time !== p.time || s.tl !== p.tl || s.playing !== p.playing) dirty = true })
    const unsubFonts = useFonts.subscribe((s, p) => { if (s.loaded !== p.loaded) dirty = true })
    // a node regenerated into a new file keeps its id: the old element would play the old file forever
    const unsubSources = useReel.subscribe((s, p) => { if (s.nodes !== p.nodes) dirty = true })
    const hide = () => {
      if (!document.hidden) return
      useEdit.getState().setPlaying(false)
      for (const { el } of els.values()) el.pause()
    }
    document.addEventListener('visibilitychange', hide)
    const media = (c: Clip) => {
      const url = sourceUrl(c.sourceNodeId) ?? ''
      let entry = els.get(c.id)
      if (entry && entry.url !== url) {
        entry.el.pause()
        entry.gain.disconnect()
        entry = undefined
      }
      if (!entry) {
        const el = document.createElement(c.type === 'video' ? 'video' : 'audio')
        el.preload = 'auto'
        el.addEventListener('seeked', touch)
        el.addEventListener('loadeddata', touch)
        if (el instanceof HTMLVideoElement) el.playsInline = true
        el.src = url
        const gain = audio.createGain()
        audio.createMediaElementSource(el).connect(gain).connect(audio.destination)
        entry = { el, gain, url }
        els.set(c.id, entry)
      }
      return entry
    }
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const state = useEdit.getState()
      const { tl, playing } = state
      const elapsed = now - last
      last = now
      const cv = canvas.current
      if (cv && `${cv.width}x${cv.height}` !== size) dirty = true
      if (!playing && !dirty) return
      let time = state.time
      if (playing) {
        time += elapsed / 1000
        const end = videoEnd(tl)
        if (time >= end) { time = end; state.setPlaying(false) }
        useEdit.setState({ time })
      }
      const live = new Set(tl.clips.map((c) => c.id))
      for (const [id, { el, gain }] of els) if (!live.has(id)) { el.pause(); gain.disconnect(); els.delete(id) }
      if (playing && audio.state === 'suspended') void audio.resume()
      for (const c of tl.clips) {
        const { el, gain } = media(c)
        const [a, b] = windowOf(tl, c)
        if (time < a || time >= b) { if (!el.paused) el.pause(); continue }
        const st = Math.max(0, Math.min(c.sourceDuration, c.sourceOffset + (time - c.startTime) * speedOf(c)))
        el.playbackRate = Math.max(0.0625, Math.min(16, speedOf(c)))
        gain.gain.value = volumeOf(tl, c) * fadeOf(tl, c, time)
        if (playing && state.playing) {
          if (el.paused) { el.currentTime = st; void el.play().catch(() => { }) } else if (Math.abs(el.currentTime - st) > DRIFT_PLAYING) el.currentTime = st
        } else {
          if (!el.paused) el.pause()
          if (Math.abs(el.currentTime - st) > DRIFT_PAUSED && !el.seeking) el.currentTime = st
        }
      }
      const ctx = cv?.getContext('2d')
      if (!cv || !ctx) return
      const pending = tl.clips.some((c) => {
        const el = els.get(c.id)?.el
        const [a, b] = windowOf(tl, c)
        return c.type === 'video' && !tl.videoTrackHiddenPerTrack[c.zIndex] && a <= time && time < b && !!el && !el.error && (el.readyState < 2 || el.seeking)
      })
      if (pending) return
      dirty = false
      const { width: w, height: h } = cv
      size = `${w}x${h}`
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, w, h)
      const draw = (c: Clip, alpha = 1) => {
        const el = els.get(c.id)?.el
        if (!(el instanceof HTMLVideoElement) || el.readyState < 2) return
        const [[s, , x], [, , y]] = matrixOf(c)
        const r = fitRect(el.videoWidth, el.videoHeight, w, h, covers(tl))
        ctx.save()
        ctx.globalAlpha = alpha
        ctx.translate(x, y)
        ctx.scale(s, s)
        if (c.maskShape === 'circle') {
          const m = maskRect(r, c.maskShape)
          ctx.beginPath()
          ctx.arc(m.left + m.width / 2, m.top + m.height / 2, m.width / 2, 0, 2 * Math.PI)
          ctx.clip()
        }
        ctx.drawImage(el, r.left, r.top, r.width, r.height)
        ctx.restore()
      }
      const tracks = [...new Set(tl.clips.filter((c) => c.type === 'video').map((c) => c.zIndex))].sort((x, y) => y - x)
      for (const z of tracks) {
        if (tl.videoTrackHiddenPerTrack[z]) continue
        const lane = tl.clips.filter((c) => c.type === 'video' && c.zIndex === z).sort((x, y) => x.startTime - y.startTime)
        const into = lane.find((c, i) => i > 0 && c.transitionIn && Math.abs(c.startTime - endOf(lane[i - 1])) < 1e-3 && Math.abs(time - c.startTime) < c.transitionIn.duration / 2)
        if (into) {
          const prev = lane[lane.indexOf(into) - 1]
          const d = into.transitionIn!.duration
          const p = (time - (into.startTime - d / 2)) / d
          const kind = into.transitionIn!.type
          if (kind === 'fadeblack' || kind === 'fadewhite') {
            ctx.fillStyle = kind === 'fadeblack' ? '#000' : '#fff'
            ctx.fillRect(0, 0, w, h)
            if (p < 0.5) draw(prev, 1 - 2 * p)
            else draw(into, 2 * p - 1)
          } else {
            draw(prev)
            draw(into, p)
          }
          continue
        }
        const clip = lane.find((c) => c.startTime <= time && time < endOf(c))
        if (clip) draw(clip)
      }
      for (const item of activeTexts(shownTexts(tl), time)) drawText(ctx, item, w, h, motionAt(item, time), wordAt(item, time))
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      unsub()
      unsubFonts()
      unsubSources()
      document.removeEventListener('visibilitychange', hide)
      for (const { el } of els.values()) el.pause()
      els.clear()
      void audio.close()
    }
  }, [])

  return (
    <div className="cr-tl-preview">
      <canvas ref={canvas} width={ow} height={oh} />
      <Transform />
    </div>
  )
}
