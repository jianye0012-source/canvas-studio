import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'

import { t } from '../platform/i18n'
import { nodeById, useReel } from '../canvas/store'
import { IconSoundOff, IconTransition } from '../ui/icons'
import { useEdit } from './editStore'
import {
  audioTrackCount, audioTrackOf, clock, dbToGain, endOf, fadesOf, heardUntil, mainClips, mainTrack, moveClip, patchClip, round, setTransition, speedOf, trimEdge,
  type Clip, type TextItem, type Timeline,
} from './model'
import { filmstrip, sourceUrl, waveform } from './sources'
import { nearestFree } from './text'
import { TrackHeads } from './TrackHeads'

export const MIN_SCALE = 2
export const MAX_SCALE = 500
/** zoom per wheel notch; the zoom buttons and keys take a bigger step */
export const ZOOM_STEP = 1.04
export const BUTTON_ZOOM_STEP = 1.25
const RULER = 28
const CLIP_MIN_WIDTH = 20
const HEAD = 72
const ROW = { video: 48, main: 64, audio: 36, text: 28 }
const INTERVALS: [number, number, number][] = [[80, 1, 10], [40, 2, 10], [15, 5, 5], [5, 10, 5], [2, 30, 6], [0, 60, 6]]

export type Row = { key: string; kind: 'text' | 'subtitle' | 'video' | 'audio'; index: number; height: number }

const edgeOf = (w: number) => Math.min(8, Math.max(CLIP_MIN_WIDTH, w) / 4)
const timecode = (s: number) => {
  const f = Math.round(s * 30)
  return [Math.floor(f / 108000), Math.floor(f / 1800) % 60, Math.floor(f / 30) % 60, f % 30].map((v) => String(v).padStart(2, '0')).join(':')
}

function rowsOf(tl: Timeline): Row[] {
  const tracks = (items: TextItem[]) => [...new Set(items.map((x) => x.track))].sort((a, b) => a - b)
  return [
    ...tracks(tl.texts).map((i) => ({ key: `t${i}`, kind: 'text' as const, index: i, height: ROW.text })),
    ...tracks(tl.subtitles).map((i) => ({ key: `s${i}`, kind: 'subtitle' as const, index: i, height: ROW.text })),
    ...Array.from({ length: tl.videoTrackCount }, (_, z) => ({ key: `v${z}`, kind: 'video' as const, index: z, height: z === mainTrack(tl) ? ROW.main : ROW.video })),
    ...Array.from({ length: audioTrackCount(tl) }, (_, i) => ({ key: `a${i}`, kind: 'audio' as const, index: i, height: ROW.audio })),
  ]
}

function VideoStrip({ clip, width, height }: { clip: Clip; width: number; height: number }) {
  const [strip, setStrip] = useState<{ step: number; frames: string[] } | null>(null)
  // a regenerated node keeps its id but changes file: the strip has to follow the new one
  const url = useReel(() => sourceUrl(clip.sourceNodeId))
  useEffect(() => {
    if (url) void filmstrip(url).then(setStrip)
  }, [url])
  if (!strip?.frames.length) return <div className="cr-tl-thumbs" />
  const tile = Math.max(1, (height * clip.width) / Math.max(1, clip.height))
  const span = clip.duration * speedOf(clip)
  return (
    <div className="cr-tl-thumbs">
      {Array.from({ length: Math.min(200, Math.ceil(width / tile)) }, (_, i) => {
        const at = clip.sourceOffset + ((i * tile) / width) * span
        const src = strip.frames[Math.min(strip.frames.length - 1, Math.round(at / strip.step))]
        return <i key={i} style={{ left: i * tile, width: tile, backgroundImage: `url(${src})` }} />
      })}
    </div>
  )
}

function Wave({ clip, width, strip = false }: { clip: Clip; width: number; strip?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const url = sourceUrl(clip.sourceNodeId)
    if (!url) return
    let alive = true
    void waveform(url).then((peaks) => {
      const cv = ref.current
      if (!alive || !cv || !peaks.length) return
      const w = Math.max(1, Math.min(4000, Math.round(width)))
      cv.width = w
      const ctx = cv.getContext('2d')!
      ctx.clearRect(0, 0, w, cv.height)
      const span = clip.duration * (clip.speed ?? 1)
      for (let x = 0; x < w; x++) {
        const at = (clip.sourceOffset + (x / w) * span) / Math.max(0.001, clip.sourceDuration)
        const v = peaks[Math.min(peaks.length - 1, Math.floor(at * peaks.length))] ?? 0
        ctx.fillStyle = strip ? '#02777f' : v > 0.75 ? '#f37021' : '#2185d0'
        const bar = Math.max(1, v * cv.height)
        ctx.fillRect(x, (cv.height - bar) / 2, 1, bar)
      }
    })
    return () => { alive = false }
  }, [clip.sourceNodeId, clip.sourceOffset, clip.duration, clip.speed, clip.sourceDuration, width, strip])
  return <canvas ref={ref} className={strip ? 'cr-tl-wave is-strip' : 'cr-tl-wave'} height={strip ? 14 : 24} />
}

interface Drag {
  mode: 'move' | 'left' | 'right' | 'seek' | 'volume' | 'text-move' | 'text-left' | 'text-right'
  id: string
  x: number
  scroll: number
  band?: DOMRect
  y: number
  base: Timeline
  moved: boolean
  guide: number | null
}

function snapTo(tl: Timeline, value: number, skip: string, time: number, threshold: number): number | null {
  const edges = [
    time,
    ...tl.clips.filter((c) => c.id !== skip).flatMap((c) => [c.startTime, endOf(c)]),
    ...[...tl.texts, ...tl.subtitles].filter((x) => x.id !== skip).flatMap((x) => [x.startTime, x.endTime]),
  ]
  const best = edges.reduce((b, e) => (Math.abs(e - value) < Math.abs(b - value) ? e : b), Infinity)
  return Math.abs(best - value) <= threshold ? best : null
}

function moveText(tl: Timeline, id: string, dt: number, mode: Drag['mode'], snap: (v: number) => number): Timeline {
  const edit = (x: TextItem, list: TextItem[]): TextItem => {
    if (x.id !== id) return x
    const others = list.filter((o) => o.id !== id && o.track === x.track)
    if (mode === 'text-left') {
      const floor = Math.max(0, ...others.filter((o) => o.endTime <= x.startTime + 1e-6).map((o) => o.endTime))
      return { ...x, startTime: round(Math.min(x.endTime - 0.1, Math.max(floor, snap(x.startTime + dt)))) }
    }
    if (mode === 'text-right') {
      const ceil = Math.min(Infinity, ...others.filter((o) => o.startTime >= x.endTime - 1e-6).map((o) => o.startTime))
      return { ...x, endTime: round(Math.min(ceil, Math.max(x.startTime + 0.1, snap(x.endTime + dt)))) }
    }
    const len = x.endTime - x.startTime
    const start = nearestFree(others, Math.max(0, snap(x.startTime + dt)), len)
    return { ...x, startTime: round(start), endTime: round(start + len) }
  }
  return { ...tl, texts: tl.texts.map((x) => edit(x, tl.texts)), subtitles: tl.subtitles.map((x) => edit(x, tl.subtitles)) }
}

const INSERT_PX = 8
const EDGE_ZONE = 40
const EDGE_STEP = 12

export function Tracks({ onContext }: { onContext: (at: { x: number; y: number }, clip: Clip) => void }) {
  const { tl, time, selected, selectedText, selectedCut, snap, live, commit, seek, select, selectText, selectCut, setPanel } = useEdit()
  const inner = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const scale = tl.scale
  const lastScale = useRef(scale)
  const left = useRef(0)
  const [guide, setGuide] = useState<number | null>(null)
  const [cutMenu, setCutMenu] = useState<{ id: string; x: number; y: number } | null>(null)
  const pointer = useRef({ clientX: 0, clientY: 0 })
  const creep = useRef(0)
  const rows = rowsOf(tl)
  const width = (tl.totalDuration + 10) * scale
  const [major, minorCount] = (() => { const [, m, n] = INTERVALS.find(([s]) => scale >= s)!; return [m, n] })()

  useLayoutEffect(() => {
    const el = scroller.current!
    const prev = lastScale.current
    lastScale.current = scale
    if (prev !== scale) el.scrollLeft = time * scale - (time * prev - left.current)
  }, [scale])

  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const x = time * scale
    if (x < el.scrollLeft || x > el.scrollLeft + el.clientWidth - 40) el.scrollLeft = Math.max(0, x - el.clientWidth / 3)
  }, [time, scale])

  const timeAt = (clientX: number) => Math.max(0, (clientX - inner.current!.getBoundingClientRect().left) / scale)
  const threshold = Math.max(0.06, 8 / scale)
  const seekAt = (clientX: number) => {
    const at = timeAt(clientX)
    const edges = snap ? tl.clips.flatMap((c) => [c.startTime, endOf(c)]).filter((v) => Math.abs(v - at) <= threshold) : []
    seek(edges.sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0] ?? at)
  }

  const rowAt = (clientY: number): { row: Row; insert: boolean } | null => {
    const boxes = [...inner.current!.querySelectorAll<HTMLElement>('[data-row]')].map((el) => ({ row: rows.find((x) => x.key === el.dataset.row)!, r: el.getBoundingClientRect() }))
    const video = boxes.filter((b) => b.row.kind === 'video')
    const audio = boxes.filter((b) => b.row.kind === 'audio')
    if (video[0] && clientY < video[0].r.top) return { row: video[0].row, insert: true }
    for (let i = 0; i < video.length - 1; i++) {
      if (clientY >= video[i].r.bottom - INSERT_PX && clientY < video[i + 1].r.top + INSERT_PX) return { row: video[i + 1].row, insert: true }
    }
    for (let i = 0; i < audio.length - 1; i++) {
      if (clientY >= audio[i].r.bottom && clientY < audio[i + 1].r.top) return { row: audio[i + 1].row, insert: true }
    }
    const last = audio[audio.length - 1]
    if (last && clientY >= last.r.top + 0.75 * last.r.height) return { row: { ...last.row, index: last.row.index + 1 }, insert: true }
    const hit = boxes.find((b) => clientY >= b.r.top && clientY < b.r.bottom)
    return hit ? { row: hit.row, insert: false } : null
  }

  const begin = (e: ReactPointerEvent, mode: Drag['mode'], id: string) => {
    if (e.button !== 0) return
    e.stopPropagation()
    const armed = mode !== 'move' || selected.includes(id)
    const band = mode === 'volume' ? e.currentTarget.getBoundingClientRect() : undefined
    drag.current = armed ? { mode, id, x: e.clientX, y: e.clientY, scroll: scroller.current!.scrollLeft, base: tl, moved: false, guide: null, band } : null
    if (mode === 'seek') seekAt(e.clientX)
    else if (mode.startsWith('text')) {
      selectText(id)
      useEdit.setState({ panel: tl.subtitles.some((x) => x.id === id) ? 'subtitle' : 'text' })
    } else {
      select([id])
      useEdit.setState({ panel: 'clip' })
    }
    if (armed) inner.current!.setPointerCapture(e.pointerId)
  }

  const result = (e: { clientX: number; clientY: number }): Timeline | null => {
    const d = drag.current
    if (!d) return null
    if (d.mode === 'volume' && d.band) {
      const gain = Math.max(0, Math.min(1, 1 - (e.clientY - d.band.top) / d.band.height))
      return patchClip(d.base, d.id, { decibel: gain <= 0.001 ? -60 : Math.round(20 * Math.log10(gain) * 2) / 2 })
    }
    const dt = (e.clientX - d.x + scroller.current!.scrollLeft - d.scroll) / scale
    const hitAt = (v: number) => (snap ? snapTo(d.base, v, d.id, time, threshold) : null)
    d.guide = null
    const sn = (v: number) => {
      const edge = hitAt(v)
      if (edge === null) return v
      d.guide = edge
      return edge
    }
    const toPlayhead = (v: number) => {
      if (!snap || Math.abs(v - time) > threshold) return v
      d.guide = time
      return time
    }
    if (d.mode === 'text-move') return moveText(d.base, d.id, dt, d.mode, sn)
    if (d.mode.startsWith('text')) return moveText(d.base, d.id, dt, d.mode, toPlayhead)
    const clip = d.base.clips.find((c) => c.id === d.id)
    if (!clip) return null
    if (d.mode === 'left') return trimEdge(d.base, d.id, 'left', toPlayhead(clip.startTime + dt))
    if (d.mode === 'right') return trimEdge(d.base, d.id, 'right', toPlayhead(endOf(clip) + dt))
    let start = Math.max(0, clip.startTime + dt)
    const head = hitAt(start)
    const tail = head === null ? hitAt(start + clip.duration) : null
    if (head !== null) start = head
    else if (tail !== null) start = tail - clip.duration
    d.guide = head ?? tail
    const hit = rowAt(e.clientY)
    let zIndex = clip.zIndex
    let insert = false
    if (hit && hit.row.kind === clip.type) {
      zIndex = clip.type === 'video' ? hit.row.index : d.base.videoTrackCount + hit.row.index
      insert = hit.insert
    }
    return moveClip(d.base, d.id, start, { zIndex, insertTrack: insert })
  }

  const follow = (e: { clientX: number; clientY: number }) => {
    const d = drag.current
    if (!d) return
    if (d.mode === 'seek') return seekAt(e.clientX)
    if (!d.moved && Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) < 3) return
    d.moved = true
    const next = result(e)
    setGuide(d.guide)
    if (next) live(next)
  }
  const stopCreep = () => {
    cancelAnimationFrame(creep.current)
    creep.current = 0
  }
  const onMove = (e: ReactPointerEvent) => {
    const d = drag.current
    if (!d) return
    pointer.current = { clientX: e.clientX, clientY: e.clientY }
    follow(pointer.current)
    const box = scroller.current!.getBoundingClientRect()
    const pull = d.mode === 'volume' ? 0 : e.clientX < box.left + EDGE_ZONE ? -EDGE_STEP : e.clientX > box.right - EDGE_ZONE ? EDGE_STEP : 0
    if (!pull) return stopCreep()
    if (creep.current) return
    const tick = () => {
      if (!drag.current) return stopCreep()
      scroller.current!.scrollLeft += pull
      follow(pointer.current)
      creep.current = requestAnimationFrame(tick)
    }
    creep.current = requestAnimationFrame(tick)
  }

  const onUp = (e: ReactPointerEvent) => {
    const d = drag.current
    const next = d?.moved && d.mode !== 'seek' ? result(e) : null
    drag.current = null
    stopCreep()
    setGuide(null)
    if (!d || d.mode === 'seek' || !d.moved) return
    useEdit.setState({ tl: d.base })
    if (next) commit(next)
  }

  useEffect(() => {
    const el = scroller.current!
    const wheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) {
        if (!e.deltaY || e.deltaX || e.shiftKey || el.scrollHeight > el.clientHeight) return
        e.preventDefault()
        el.scrollLeft = Math.max(0, el.scrollLeft + e.deltaY)
        return
      }
      e.preventDefault()
      const { tl } = useEdit.getState()
      useEdit.setState({ tl: { ...tl, scale: Math.max(MIN_SCALE, Math.min(MAX_SCALE, tl.scale * (e.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP))) } })
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])

  const main = mainTrack(tl)
  const cuts = mainClips(tl).slice(1)

  const clipView = (c: Clip) => {
    const left = c.startTime * scale
    const w = Math.max(CLIP_MIN_WIDTH, c.duration * scale)
    const name = nodeById(c.sourceNodeId)?.data.name ?? ''
    return (
      <div
        key={c.id}
        className={`cr-tl-clip is-${c.type}${selected.includes(c.id) ? ' is-selected' : ''}`}
        style={{ left, width: w, '--edge': `${edgeOf(w)}px` } as CSSProperties}
        onPointerDown={(e) => begin(e, 'move', c.id)}
        onContextMenu={(e) => { e.preventDefault(); select([c.id]); onContext({ x: e.clientX, y: e.clientY }, c) }}
      >
        {c.type === 'video' ? <VideoStrip clip={c} width={w} height={(c.zIndex === main ? ROW.main : ROW.video) - 4 - (c.embedAudioMuted ? 0 : 14)} /> : <Wave clip={c} width={w} />}
        {c.type === 'video' && !c.embedAudioMuted && <Wave clip={c} width={w} strip />}
        {c.type === 'audio' && fadesOf(tl, c).map((s, i) => s > 0 && (
          <span key={i} className={`cr-tl-fade is-${i ? 'out' : 'in'}`} style={{ width: s * scale, ...(i ? { right: (endOf(c) - heardUntil(tl, c)) * scale } : {}) }} />
        ))}
        {(c.type === 'audio' || !c.embedAudioMuted) && (
          <span className={`cr-tl-volband${c.type === 'video' ? ' is-strip' : ''}`} onPointerDown={(e) => { if ((e.target as HTMLElement).tagName === 'I') begin(e, 'volume', c.id) }}>
            <i style={{ bottom: `${Math.min(1, dbToGain(c.decibel)) * 100}%` }} title={`${c.decibel ?? 0} dB`} />
          </span>
        )}
        <span className="cr-tl-clip-name">{name} {timecode(c.duration)}{c.speed ? ` · ${c.speed}x` : ''}{c.embedAudioMuted && <IconSoundOff size={12} />}</span>
        <span className="cr-tl-edge is-left" onPointerDown={(e) => begin(e, 'left', c.id)} />
        <span className="cr-tl-edge is-right" onPointerDown={(e) => begin(e, 'right', c.id)} />
      </div>
    )
  }

  const textView = (x: TextItem, kind: 'text' | 'subtitle') => (
    <div
      key={x.id}
      className={`cr-tl-text is-${kind}${selectedText === x.id ? ' is-selected' : ''}`}
      style={{ left: x.startTime * scale, width: Math.max(CLIP_MIN_WIDTH, (x.endTime - x.startTime) * scale), '--edge': `${edgeOf((x.endTime - x.startTime) * scale)}px` } as CSSProperties}
      onPointerDown={(e) => begin(e, 'text-move', x.id)}
      onDoubleClick={() => setPanel(kind)}
    >
      <span className="cr-tl-clip-name">{x.text || t('edit.emptyText')}</span>
      <span className="cr-tl-edge is-left" onPointerDown={(e) => begin(e, 'text-left', x.id)} />
      <span className="cr-tl-edge is-right" onPointerDown={(e) => begin(e, 'text-right', x.id)} />
    </div>
  )

  return (
    <div className="cr-tl">
      <TrackHeads rows={rows} width={HEAD} ruler={RULER} />
      <div className="cr-tl-scroll" ref={scroller} onScroll={(e) => { left.current = e.currentTarget.scrollLeft }}>
        <div className="cr-tl-inner" ref={inner} style={{ width }} onPointerMove={onMove} onPointerUp={onUp} onPointerDown={(e) => begin(e, 'seek', '')}>
          <div className="cr-tl-ruler" style={{ height: RULER }}>
            {Array.from({ length: Math.ceil(tl.totalDuration / major) + 2 }, (_, i) => (
              <div key={i} className="cr-tl-tick" style={{ left: i * major * scale, width: major * scale }}>
                <span>{clock(i * major)}</span>
                {Array.from({ length: minorCount - 1 }, (_, j) => <i key={j} style={{ left: ((j + 1) * major * scale) / minorCount }} />)}
              </div>
            ))}
          </div>
          {rows.map((r) => (
            <div key={r.key} data-row={r.key} className={`cr-tl-row is-${r.kind}${r.kind === 'video' && r.index === main ? ' is-main' : ''}`} style={{ height: r.height }}>
              {r.kind === 'text' && tl.texts.filter((x) => x.track === r.index).map((x) => textView(x, 'text'))}
              {r.kind === 'subtitle' && tl.subtitles.filter((x) => x.track === r.index).map((x) => textView(x, 'subtitle'))}
              {r.kind === 'video' && tl.clips.filter((c) => c.type === 'video' && c.zIndex === r.index).map(clipView)}
              {r.kind === 'audio' && tl.clips.filter((c) => c.type === 'audio' && audioTrackOf(tl, c) === r.index).map(clipView)}
              {r.kind === 'video' && r.index === main && cuts.map((c) => (
                <button
                  key={`cut-${c.id}`}
                  className={`cr-tl-cut${c.transitionIn ? ' has-transition' : ''}${selectedCut === c.id ? ' is-selected' : ''}`}
                  style={{ left: c.startTime * scale, width: c.transitionIn ? Math.max(16, c.transitionIn.duration * scale) : 16 }}
                  title={c.transitionIn ? t(`edit.transition.${c.transitionIn.type}`) : t('edit.addTransition')}
                  onPointerDown={(e) => { e.stopPropagation(); selectCut(c.id) }}
                  onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); if (c.transitionIn) setCutMenu({ id: c.id, x: e.clientX, y: e.clientY }) }}
                >
                  <IconTransition size={12} />
                </button>
              ))}
              {r.kind === 'video' && r.index === main && !mainClips(tl).length && <div className="cr-tl-hint">{t('edit.noVideo')}</div>}
            </div>
          ))}
          {cutMenu && (
            <>
              <div className="cr-tl-menu-mask" onPointerDown={(e) => { e.stopPropagation(); setCutMenu(null) }} />
              <div className="cr-zoom-menu cr-tl-cutmenu" style={{ left: cutMenu.x, top: cutMenu.y }} onPointerDown={(e) => e.stopPropagation()}>
                <button onClick={() => { selectCut(cutMenu.id); setPanel('transition'); setCutMenu(null) }}>{t('edit.changeTransition')}</button>
                <button className="is-danger" onClick={() => { commit(setTransition(tl, [cutMenu.id], undefined)); setCutMenu(null) }}>{t('edit.removeTransition')}</button>
              </div>
            </>
          )}
          {guide !== null && Math.abs(guide - time) > 1e-6 && <div className="cr-tl-snapline" style={{ left: guide * scale, top: RULER }} />}
          <div className={`cr-tl-playhead${guide !== null && Math.abs(guide - time) <= 1e-6 ? ' is-snapped' : ''}`} style={{ left: time * scale }} />
        </div>
      </div>
    </div>
  )
}
