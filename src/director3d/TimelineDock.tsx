import { useEffect, useMemo, useRef, useState } from 'react'

import { t } from '../platform/i18n'
import { IconChevron, IconPlus } from '../ui/icons'
import '../styles/d3timeline.css'
import type { DirectorEngine } from './engine'
import { exportSize, recordAnimation, videoToCanvas } from './exportVideo'
import { ExportSettings } from './ExportSettings'
import { MAX_DURATION, type Composition } from './model'
import { NumberBox } from './panels/fields'
import { PathDrawer } from './PathDrawer'
import { PreciseToggle } from './precise'
import { Playback } from './playback'
import { useDirector } from './store'
import { sampleComposition } from './timeline'
import { exportMotionReference } from './commands'
import { IconFit, IconLoop, IconPause, IconPlay, IconRewind } from './timelineIcons'
import { useTimeline } from './timelineState'
import { autoKey, ensureTrack } from './trackEdit'
import { LABEL_W, TrackRows } from './TrackRows'
import { canRecord } from '../three/record'

interface Props {
  nodeId: string
  engine: DirectorEngine
  composition: Composition
  selected: string[]
}

const r2 = (n: number) => Math.round(n * 100) / 100

export function TimelineDock() {
  const { nodeId, engine, composition, selected } = useDirector()
  return nodeId && engine && composition ? <Dock nodeId={nodeId} engine={engine} composition={composition} selected={selected} /> : null
}

function Dock({ nodeId, engine, composition: c, selected }: Props) {
  const { commit, select, notify } = useDirector.getState()
  const rendering = useDirector((s) => s.rendering)
  const state = useTimeline()
  const { time, playing, loop, autoKey: auto, frames, fps, zoom, height, exporting, collapsed, set } = state
  const duration = c.animation.duration
  const body = useRef<HTMLDivElement>(null)
  const tools = useRef<HTMLDivElement>(null)
  const [laneW, setLaneW] = useState(800)
  const pps = (laneW / duration) * zoom
  const prev = useRef(c)
  const ours = useRef<Composition | null>(null)
  const sampled = useMemo(() => sampleComposition(c, time), [c, time])
  const mainName = t('d3t.mainCamera')

  const write = (next: Composition) => {
    ours.current = next
    commit(next)
  }
  const seek = (v: number) => set({ time: r2(Math.min(duration, Math.max(0, v))) })

  useEffect(() => {
    const before = prev.current
    prev.current = c
    if (!auto || c === ours.current || before === c) return
    const keyed = autoKey(before, c, time, mainName)
    if (keyed !== c) write(keyed)
  }, [c])

  useEffect(() => {
    const id = requestAnimationFrame(() => Playback.of(engine).seek(time))
    return () => cancelAnimationFrame(id)
  }, [engine, c, time])

  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    let id = 0
    const tick = (now: number) => {
      const { time: at, loop: looping } = useTimeline.getState()
      let next = at + (now - last) / 1000
      last = now
      if (next >= duration) {
        if (!looping) return set({ time: duration, playing: false })
        next %= duration
      }
      set({ time: next })
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [playing, duration])

  useEffect(() => {
    const el = body.current!
    const ro = new ResizeObserver(() => setLaneW(Math.max(200, el.clientWidth - LABEL_W - tools.current!.offsetWidth - 24)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName
      if (e.code !== 'Space' || tag === 'INPUT' || tag === 'TEXTAREA') return
      e.preventDefault()
      const s = useTimeline.getState()
      s.set({ playing: !s.playing, time: !s.playing && s.time >= duration ? 0 : s.time })
    }
    document.addEventListener('keydown', key, true)
    return () => document.removeEventListener('keydown', key, true)
  }, [duration])

  const resize = (e: React.PointerEvent) => {
    const el = e.currentTarget as HTMLElement
    el.setPointerCapture(e.pointerId)
    const y0 = e.clientY
    const h0 = height
    const move = (ev: PointerEvent) => set({ height: Math.min(innerHeight * 0.7, Math.max(120, h0 + y0 - ev.clientY)) })
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
  }

  const scrub = (e: React.PointerEvent) => {
    const lane = e.currentTarget as HTMLElement
    lane.setPointerCapture(e.pointerId)
    const at = (x: number) => seek((x - lane.getBoundingClientRect().left) / pps)
    at(e.clientX)
    const move = (ev: PointerEvent) => at(ev.clientX)
    const up = () => {
      lane.removeEventListener('pointermove', move)
      lane.removeEventListener('pointerup', up)
    }
    lane.addEventListener('pointermove', move)
    lane.addEventListener('pointerup', up)
  }

  const addTrack = () => {
    const made = selected.length ? ensureTrack(c, selected[0], mainName) : null
    if (!made) return notify(t('d3t.selectFirst'))
    write(made[0])
    set({ expanded: [...state.expanded, made[1].track.id] })
  }

  const exportVideo = async () => {
    const { exportAspect, exportDuration } = useTimeline.getState()
    const size = exportSize(exportAspect ?? c.aspectRatio)
    if (!(await canRecord(size.width, size.height, fps).catch(() => false))) return notify(t('d3t.mp4Unsupported'))
    set({ playing: false, exporting: 0 })
    try {
      const rec = await recordAnimation(engine, c, size, fps, (k) => set({ exporting: k }), exportDuration ?? duration)
      await videoToCanvas(nodeId, rec)
      notify(t('d3t.exportDone'))
    } catch {
      notify(t('d3t.exportFailed'))
    } finally {
      set({ exporting: null })
      Playback.of(engine).seek(useTimeline.getState().time)
    }
  }

  const exportMotion = async () => {
    if (!(await canRecord(640, 480, fps).catch(() => false))) return notify(t('d3t.mp4Unsupported'))
    set({ playing: false })
    try {
      await exportMotionReference(fps)
    } catch {
      notify(t('d3t.exportFailed'))
    } finally {
      Playback.of(engine).seek(useTimeline.getState().time)
    }
  }

  const shown = (v: number) => (frames ? Math.round(v * fps) : v)
  const parse = (v: number) => (frames ? v / fps : v)
  const ticks = Array.from({ length: Math.floor(duration * 10) + 1 }, (_, i) => i / 10)

  return (
    <div className={`d3t-dock${collapsed ? ' is-collapsed' : ''}`} style={{ height: collapsed ? undefined : height }}>
      {!collapsed && <div className="d3t-resize" onPointerDown={resize} aria-label={t('d3t.resize')} />}
      <div className="d3t-scroll" ref={body}>
        <div className="d3t-row d3t-head">
          <div className="d3t-label d3t-controls" style={{ width: LABEL_W }}>
            <button
              className="d3t-icon-btn"
              onClick={() => set({ playing: !playing, time: !playing && time >= duration ? 0 : time })}
              aria-label={t(playing ? 'd3t.pause' : 'd3t.play')}
            >
              {playing ? <IconPause /> : <IconPlay />}
            </button>
            <button className="d3t-icon-btn" onClick={() => set({ time: 0 })} aria-label={t('d3t.toStart')}><IconRewind /></button>
            <button className={`d3t-icon-btn${loop ? ' is-on' : ''}`} onClick={() => set({ loop: !loop })} aria-label={t('d3t.loop')}><IconLoop /></button>
            <span className="d3t-time">
              <NumberBox value={shown(time)} digits={frames ? 0 : 2} onChange={(v) => seek(parse(v))} />
              <NumberBox
                value={shown(duration)}
                digits={frames ? 0 : 2}
                onChange={(v) => write({ ...c, animation: { ...c.animation, duration: r2(Math.min(MAX_DURATION, Math.max(1, parse(v)))) } })}
              />
              <button onClick={() => set({ frames: !frames })}>{frames ? t('d3t.unitFrames') : t('d3t.unitSeconds')}</button>
            </span>
            <button className={`d3t-auto${auto ? ' is-on' : ''}`} onClick={() => set({ autoKey: !auto })}>{t('d3t.autoKey')}</button>
            <button className="d3t-add" onClick={addTrack} disabled={!selected.length}><IconPlus size={12} />{t('d3t.newTrack')}</button>
          </div>
          <div className="d3t-ruler" style={{ width: duration * pps }} onPointerDown={scrub}>
            {ticks.map((v) => {
              const major = Math.abs(v - Math.round(v)) < 1e-6
              return (
                <span key={v} className={`d3t-tick${major ? ' is-major' : ''}`} style={{ left: v * pps }}>
                  {major && <em>{frames ? `${Math.round(v * fps)}f` : `${Math.round(v)}s`}</em>}
                </span>
              )
            })}
          </div>
          <div className="d3t-tools" ref={tools}>
            <input type="range" min={1} max={8} step={0.1} value={zoom} onChange={(e) => set({ zoom: Number(e.target.value) })} aria-label={t('d3t.zoom')} />
            <button className="d3t-icon-btn" onClick={() => set({ zoom: 1 })} aria-label={t('d3t.fit')}><IconFit /></button>
            <label className="d3t-fps">
              <select value={fps} onChange={(e) => set({ fps: Number(e.target.value) as 30 | 60 })}>
                {[30, 60].map((f) => <option key={f} value={f}>{t('d3t.fps', f)}</option>)}
              </select>
              <IconChevron size={10} />
            </label>
            <ExportSettings duration={duration} />
            <PreciseToggle />
            <button className="d3t-export is-ghost" onClick={() => void exportMotion()} disabled={exporting !== null || rendering !== null} title={t('d3g.motionHint')}>
              {rendering === null ? t('d3g.motion') : t('d3g.rendering', Math.round(rendering * 100))}
            </button>
            <button className="d3t-export" onClick={() => void exportVideo()} disabled={exporting !== null}>
              {exporting === null ? t('d3t.export') : t('d3t.exporting', Math.round(exporting * 100))}
            </button>
            <button
              className={`d3t-icon-btn d3t-collapse${collapsed ? ' is-on' : ''}`}
              onClick={() => set({ collapsed: !collapsed })}
              aria-label={t(collapsed ? 'd3t.expandDock' : 'd3t.collapseDock')}
              title={t(collapsed ? 'd3t.expandDock' : 'd3t.collapseDock')}
            >
              <IconChevron size={12} />
            </button>
          </div>
        </div>
        <div className="d3t-rows">
          <TrackRows composition={c} sampled={sampled} pps={pps} selected={selected} commit={write} select={select} seek={seek} />
          {!c.characters.length && !c.props.length && !c.animation.characterTracks.length && <div className="d3t-empty">{t('d3t.emptyHint')}</div>}
          <div className="d3t-playhead" style={{ left: LABEL_W + time * pps }} />
        </div>
      </div>
      <PathDrawer engine={engine} composition={c} commit={write} />
    </div>
  )
}
