import { useEffect, useRef, useState } from 'react'

import { t } from '../platform/i18n'
import { IconChevron, IconPlus } from '../ui/icons'
import '../styles/d3timeline.css'
import type { DirectorEngine } from './engine'
import { ExportError, exportSize, recordAnimation, videoToCanvas } from './exportVideo'
import { ExportSettings } from './ExportSettings'
import { MAX_DURATION, type Composition } from './model'
import { NumberBox } from './panels/fields'
import { PathDrawer } from './PathDrawer'
import { PreciseToggle } from './precise'
import { Playback } from './playback'
import { togglePlay } from './Player'
import { useDirector } from './store'
import { exportMotionReference } from './commands'
import { IconDiamond, IconLoop, IconPause, IconPlay } from './timelineIcons'
import { clampScale, scaleRange, useWheel } from './timelineInput'
import { endGuide } from './guideSteps'
import { TimelineGuide } from './TimelineGuide'
import { dockHeight, useTimeline } from './timelineState'
import { newTrack, removeTrack, trackFor, trackKind } from './trackEdit'
import { LABEL_W, TrackRows } from './TrackRows'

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
  const { time, playing, loop, autoKey: auto, ms, fps, scale, height, exporting, collapsed, set } = state
  const duration = c.animation.duration
  const body = useRef<HTMLDivElement>(null)
  const tools = useRef<HTMLDivElement>(null)
  const still = useRef(time)
  const [laneW, setLaneW] = useState(800)
  const range = scaleRange(laneW / duration)
  const pps = clampScale(scale, range)
  const mainName = t('d3t.mainCamera')

  const seek = (v: number) => set({ time: r2(Math.min(duration, Math.max(0, v))) })

  useEffect(() => {
    set({ collapsed: false })
    return () => set({ curve: null, drawMenu: null, guide: null })
  }, [])

  useEffect(() => {
    const el = body.current!
    const ro = new ResizeObserver(() => setLaneW(Math.max(200, el.clientWidth - LABEL_W - tools.current!.offsetWidth - 24)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useWheel(body, laneW / duration)

  const resize = (e: React.PointerEvent) => {
    if (collapsed) return set({ collapsed: false })
    const el = e.currentTarget as HTMLElement
    el.setPointerCapture(e.pointerId)
    const y0 = e.clientY
    const h0 = height
    const move = (ev: PointerEvent) => set({ height: dockHeight(h0 + y0 - ev.clientY, innerHeight) })
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
  }

  const scrub = (e: React.PointerEvent, at: (x: number) => number) => {
    const el = e.currentTarget as HTMLElement
    el.setPointerCapture(e.pointerId)
    seek(at(e.clientX))
    const move = (ev: PointerEvent) => seek(at(ev.clientX))
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
  }
  const fromRuler = (e: React.PointerEvent) => {
    const left = e.currentTarget.getBoundingClientRect().left
    scrub(e, (x) => (x - left) / pps)
  }
  const fromGrip = (e: React.PointerEvent) => {
    e.stopPropagation()
    const [x0, t0] = [e.clientX, time]
    scrub(e, (x) => t0 + (x - x0) / pps)
  }

  const target = selected[0]
  const kind = target ? trackKind(c, target) : null
  const own = target ? trackFor(c.animation, target) : undefined
  const trackButton = () => {
    if (own) {
      commit(removeTrack(c, own))
      return set({ picked: null })
    }
    const made = target && newTrack(c, target, mainName)
    if (made) commit(made[0])
  }

  const exportVideo = async () => {
    const { exportAspect, exportDuration } = useTimeline.getState()
    const size = exportSize(exportAspect ?? c.aspectRatio)
    set({ playing: false, exporting: 0 })
    notify(t('d3t.exportStarted'))
    try {
      const rec = await recordAnimation(engine, c, size, fps, (k) => set({ exporting: k }), exportDuration ?? duration)
      await videoToCanvas(nodeId, rec)
      notify(t('d3t.exportDone'))
    } catch (e) {
      notify(e instanceof ExportError ? e.message : t('d3t.exportFailed'))
    } finally {
      set({ exporting: null })
      Playback.of(engine).seek(useTimeline.getState().time)
    }
  }

  const exportMotion = async () => {
    set({ playing: false })
    try {
      await exportMotionReference(fps)
    } catch {
      notify(t('d3t.exportFailed'))
    } finally {
      Playback.of(engine).seek(useTimeline.getState().time)
    }
  }

  const shown = (v: number) => (ms ? Math.round(v * 1000) : v)
  const parse = (v: number) => (ms ? v / 1000 : v)
  if (!playing) still.current = time
  const ticks = Array.from({ length: Math.floor(duration * 10) + 1 }, (_, i) => i / 10)

  return (
    <div className={`d3t-dock${collapsed ? ' is-collapsed' : ''}`} style={{ height: collapsed ? undefined : dockHeight(height, innerHeight) }}>
      <div className="d3t-resize" onPointerDown={resize} title={t(collapsed ? 'd3t.expandDock' : 'd3t.resize')} />
      <div className="d3t-scroll" ref={body}>
        <div className="d3t-row d3t-head">
          <div className="d3t-label d3t-controls" style={{ width: LABEL_W }}>
            <button
              className="d3t-icon-btn"
              onClick={togglePlay}
              data-guide="play"
              aria-label={t(playing ? 'd3t.pause' : 'd3t.play')}
            >
              {playing ? <IconPause /> : <IconPlay />}
            </button>
            <button className={`d3t-icon-btn${auto ? ' is-on' : ''}`} onClick={() => set({ autoKey: !auto })} aria-pressed={auto} aria-label={t('d3t.autoKey')} title={t('d3t.autoKey')}>
              <IconDiamond filled={auto} />
            </button>
            <button className={`d3t-icon-btn${loop ? ' is-on' : ''}`} onClick={() => set({ loop: !loop })} aria-label={t('d3t.loop')}><IconLoop /></button>
            <span className="d3t-time">
              <NumberBox value={shown(still.current)} digits={ms ? 0 : 2} fixed onChange={(v) => seek(parse(v))} />
              <NumberBox
                value={shown(duration)}
                digits={ms ? 0 : 2}
                fixed
                onChange={(v) => commit({ ...c, animation: { ...c.animation, duration: r2(Math.min(MAX_DURATION, Math.max(1, parse(v)))) } })}
              />
              <button title={t('d3t.switchUnit', t(ms ? 'd3t.unitSeconds' : 'd3t.unitMs'))} onClick={() => set({ ms: !ms })}>
                {t(ms ? 'd3t.unitMs' : 'd3t.unitSeconds')}
              </button>
            </span>
            {kind !== 'camera' && (
              <button className="d3t-add" data-guide="add-track" onClick={trackButton} disabled={!kind} title={t(own ? 'd3t.removeTrackTip' : 'd3t.newTrackTip')}>
                {own ? t('d3t.removeTrack') : <><IconPlus size={12} />{t('d3t.newTrack')}</>}
              </button>
            )}
          </div>
          <div className="d3t-ruler" style={{ width: duration * pps }} onPointerDown={fromRuler}>
            {ticks.map((v) => {
              const major = Math.abs(v - Math.round(v)) < 1e-6
              return (
                <span key={v} className={`d3t-tick${major ? ' is-major' : ''}`} style={{ left: v * pps }}>
                  {major && <em>{`${Math.round(v)}s`}</em>}
                </span>
              )
            })}
            <span className="d3t-playhead-grip" style={{ left: time * pps }} onPointerDown={fromGrip} />
          </div>
          <div className="d3t-tools" ref={tools}>
            <input type="range" min={0} max={100} value={((pps - range[0]) / (range[1] - range[0])) * 100} aria-label={t('d3t.zoom')}
              onChange={(e) => set({ scale: range[0] + (Number(e.target.value) / 100) * (range[1] - range[0]) })} />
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
            <button className="d3t-export" data-guide="export" disabled={exporting !== null}
              onClick={() => { if (useTimeline.getState().guide !== null) endGuide(); void exportVideo() }}>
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
          <TrackRows composition={c} pps={pps} selected={selected} commit={commit} select={select} seek={seek} />
          {!c.characters.length && !c.props.length && !c.animation.characterTracks.length && <div className="d3t-empty">{t('d3t.emptyHint')}</div>}
          <div className="d3t-playhead" style={{ left: LABEL_W + time * pps }} />
        </div>
      </div>
      <PathDrawer engine={engine} composition={c} commit={commit} />
      <TimelineGuide />
    </div>
  )
}
