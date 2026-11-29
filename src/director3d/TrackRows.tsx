import { useRef, useState } from 'react'

import { t } from '../platform/i18n'
import { IconChevron, IconChevronRight } from '../ui/icons'
import { ClipMenu } from './ClipMenu'
import { CurveEditor } from './CurveEditor'
import { MAIN_CAMERA_ID, type CameraTrack, type CharacterTrack, type Composition, type PropTrack, type TrackProperty, type Vec3 } from './model'
import { DrawMenu } from './DrawMenu'
import { sameTime } from './timeline'
import { IconDiamond, IconNext, IconPrev } from './timelineIcons'
import { useTimeline } from './timelineState'
import { deleteKey, isActive, moveKey, patchTrack, removeTrack, setKey, setSpeedCurve, tracksOf, type TrackRef } from './trackEdit'

export const LABEL_W = 400
const CLIP_LAYER_H = 16

interface Row { key: string; targetId: string; name: string; ref: TrackRef | null; props: TrackProperty[] }

const PROPS: Record<TrackRef['kind'], TrackProperty[]> = {
  character: ['position', 'rotation', 'scale', 'pose'],
  prop: ['position', 'rotation', 'scale'],
  group: ['position', 'rotation', 'scale'],
  camera: ['position', 'lookAt', 'fov'],
}

function keyTimes(ref: TrackRef, prop: TrackProperty): number[] {
  if (ref.kind === 'character') {
    const tr = ref.track as CharacterTrack
    return prop === 'pose' ? tr.poseKeyframes.map((k) => k.time) : tr.transformKeyframes.filter((k) => k[prop as 'position'] !== undefined).map((k) => k.time)
  }
  return ((ref.track as PropTrack | CameraTrack).keyframes as { time: number }[]).filter((k) => (k as Record<string, unknown>)[prop] !== undefined).map((k) => k.time)
}

function nameOf(c: Composition, ref: TrackRef): string {
  if (ref.kind === 'camera') return (ref.track as CameraTrack).name || c.cameras.find((e) => e.id === ref.track.targetId)?.label || ''
  return [...c.characters, ...c.props, ...c.characterGroups].find((e) => e.id === ref.track.targetId)?.label ?? ''
}

function rowsOf(c: Composition): Row[] {
  const rows: Row[] = tracksOf(c.animation).map((ref) => {
    const keyed = PROPS[ref.kind].filter((p) => keyTimes(ref, p).length)
    return { key: ref.track.id, targetId: ref.track.targetId, name: nameOf(c, ref), ref, props: keyed.length ? keyed : ['position'] }
  })
  const main = c.cameras.find((e) => e.id === MAIN_CAMERA_ID) ?? c.cameras[0]
  if (main && !rows.some((r) => r.targetId === main.id)) rows.push({ key: `main-${main.id}`, targetId: main.id, name: t('d3t.mainCamera'), ref: null, props: ['position'] })
  return rows
}

const fmt = (v: unknown): string => {
  if (typeof v === 'number') return String(Math.round(v * 100) / 100)
  if (v && typeof v === 'object' && 'x' in v) return [(v as Vec3).x, (v as Vec3).y, (v as Vec3).z].map(fmt).join(',')
  return ''
}

function valueOf(sampled: Composition, targetId: string, prop: TrackProperty): string {
  const e = [...sampled.characters, ...sampled.props, ...sampled.cameras].find((x) => x.id === targetId) as Record<string, unknown> | undefined
  if (!e || prop === 'pose') return ''
  return fmt(e[prop])
}

interface Props {
  composition: Composition
  sampled: Composition
  pps: number
  selected: string[]
  commit: (next: Composition) => void
  select: (ids: string[]) => void
  seek: (time: number) => void
}

export function TrackRows({ composition: c, sampled, pps, selected, commit, select, seek }: Props) {
  const { time, expanded, set } = useTimeline()
  const [curve, setCurve] = useState<{ row: Row; prop: TrackProperty; span: [number, number] | null } | null>(null)
  const latest = useRef(c)
  latest.current = c
  const [menu, setMenu] = useState<{ row: Row; prop?: TrackProperty; x: number; y: number } | null>(null)
  const [clipMenu, setClipMenu] = useState<{ trackId: string; clipId: string; x: number; y: number } | null>(null)
  const menuClip = clipMenu && c.animation.characterTracks.find((tr) => tr.id === clipMenu.trackId)?.motionClips.find((m) => m.id === clipMenu.clipId)
  const mainName = t('d3t.mainCamera')
  const width = c.animation.duration * pps
  const toggle = (key: string) => set({ expanded: expanded.includes(key) ? expanded.filter((k) => k !== key) : [...expanded, key] })

  const dragKey = (ref: TrackRef, from: number) => (e: React.PointerEvent) => {
    e.stopPropagation()
    seek(from)
    const el = e.currentTarget as HTMLElement
    el.setPointerCapture(e.pointerId)
    const x0 = e.clientX
    let to = from
    const move = (ev: PointerEvent) => {
      to = Math.min(c.animation.duration, Math.max(0, Math.round((from + (ev.clientX - x0) / pps) * 100) / 100))
      el.style.transform = `translateX(${(to - from) * pps}px)`
    }
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.style.transform = ''
      if (Math.abs(to - from) > 0.01) {
        commit(moveKey(c, ref, from, to))
        seek(to)
      }
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
  }

  const toggleKey = (row: Row, prop: TrackProperty) => {
    const at = row.ref ? keyTimes(row.ref, prop).find((k) => sameTime(k, time)) : undefined
    commit(at !== undefined ? deleteKey(c, row.ref!, prop, at) : setKey(c, row.targetId, [prop], time, mainName))
  }

  const jump = (row: Row, prop: TrackProperty, dir: 1 | -1) => {
    const times = row.ref ? keyTimes(row.ref, prop) : []
    const next = dir > 0 ? times.find((k) => k > time + 1e-3) : [...times].reverse().find((k) => k < time - 1e-3)
    if (next !== undefined) seek(next)
  }

  const span = (row: Row, prop: TrackProperty): [number, number] | null => {
    const times = row.ref ? keyTimes(row.ref, prop) : []
    const i = times.findIndex((k, j) => j < times.length - 1 && time >= k && time <= times[j + 1])
    return i < 0 ? null : [times[i], times[i + 1]]
  }

  return (
    <>
      {rowsOf(c).map((row) => {
        const open = expanded.includes(row.key)
        const isSel = selected.includes(row.targetId)
        const all = row.ref ? [...new Set(PROPS[row.ref.kind].flatMap((p) => keyTimes(row.ref!, p)))].sort((a, b) => a - b) : []
        const clips = row.ref?.kind === 'character' ? (row.ref.track as CharacterTrack).motionClips : []
        const layers = Math.max(1, ...clips.map((m) => (m.layer ?? 0) + 1))
        return (
          <div key={row.key} className="d3t-group">
            <div
              className={`d3t-row d3t-track${isSel ? ' is-selected' : ''}${row.ref && row.ref.kind === 'camera' && isActive(c, row.ref.track) ? ' is-active' : ''}`}
              style={layers > 1 ? { height: 18 + layers * CLIP_LAYER_H } : undefined}
            >
              <div
                className="d3t-label"
                style={{ width: LABEL_W }}
                onClick={() => select([row.targetId])}
                onContextMenu={(e) => { e.preventDefault(); if (row.ref) setMenu({ row, x: e.clientX, y: e.clientY }) }}
              >
                <button className="d3t-chev" onClick={(e) => { e.stopPropagation(); toggle(row.key) }}>{open ? <IconChevron size={10} /> : <IconChevronRight size={10} />}</button>
                <span className="d3t-name">{row.name}</span>
                <DrawMenu targetId={row.targetId} composition={c} commit={commit} />
              </div>
              <div className="d3t-lane" style={{ width }} onPointerDown={(e) => seek((e.clientX - e.currentTarget.getBoundingClientRect().left) / pps)}>
                <div className="d3t-bar" style={{ left: 0, width }} />
                {clips.map((m) => (
                  <div key={m.id} className={`d3t-clip${m.reverse ? ' is-reversed' : ''}${m.locked ? ' is-locked' : ''}${m.loop === false ? '' : ' is-loop'}`} title={t('d3m.clip.menu')}
                    style={{
                      left: m.start * pps,
                      width: Math.max(4, (m.end - m.start) * pps),
                      ...(layers > 1 ? { top: 9 + (layers - 1 - (m.layer ?? 0)) * CLIP_LAYER_H, bottom: 'auto', height: CLIP_LAYER_H - 2 } : null),
                    }}
                    onPointerDown={(e) => e.stopPropagation()} onClick={(e) => setClipMenu({ trackId: row.ref!.track.id, clipId: m.id, x: e.clientX, y: e.clientY })}
                    onContextMenu={(e) => { e.preventDefault(); setClipMenu({ trackId: row.ref!.track.id, clipId: m.id, x: e.clientX, y: e.clientY }) }}>
                    {t(`d3t.motion.${m.motion}`)}{m.speed && m.speed !== 1 ? ` ×${m.speed}` : ''}
                  </div>
                ))}
                {!open && all.map((k) => (
                  <span key={k} className="d3t-key is-summary" style={{ left: k * pps }} onPointerDown={dragKey(row.ref!, k)}><IconDiamond size={10} filled /></span>
                ))}
              </div>
            </div>
            {open && row.props.concat(row.ref ? PROPS[row.ref.kind].filter((p) => !row.props.includes(p) && keyTimes(row.ref!, p).length) : []).map((prop) => {
              const times = row.ref ? keyTimes(row.ref, prop) : []
              const here = times.some((k) => sameTime(k, time))
              return (
                <div key={prop} className="d3t-row d3t-prop">
                  <div className="d3t-label" style={{ width: LABEL_W }} onContextMenu={(e) => { e.preventDefault(); if (row.ref) setMenu({ row, prop, x: e.clientX, y: e.clientY }) }}>
                    <span className="d3t-prop-name">{t(`d3t.prop.${prop}`)}</span>
                    <span className="d3t-keynav">
                      <button onClick={() => jump(row, prop, -1)} aria-label={t('d3t.prevKey')}><IconPrev /></button>
                      <button className={here ? 'is-on' : ''} onClick={() => toggleKey(row, prop)} aria-label={t(here ? 'd3t.removeKey' : 'd3t.addKey')}>
                        <IconDiamond size={12} filled={here} />
                      </button>
                      <button onClick={() => jump(row, prop, 1)} aria-label={t('d3t.nextKey')}><IconNext /></button>
                    </span>
                    <span className="d3t-value">{valueOf(sampled, row.targetId, prop)}</span>
                  </div>
                  <div className="d3t-lane" style={{ width }} onPointerDown={(e) => seek((e.clientX - e.currentTarget.getBoundingClientRect().left) / pps)}>
                    {times.map((k) => (
                      <span key={k} className="d3t-key" style={{ left: k * pps }} title={t('d3t.keyTip', k.toFixed(2))}
                        onPointerDown={dragKey(row.ref!, k)} onDoubleClick={(e) => { e.stopPropagation(); commit(deleteKey(c, row.ref!, prop, k)) }}>
                        <IconDiamond size={12} filled />
                      </span>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        )
      })}
      {menu && (
        <div className="d3t-menu-mask" onPointerDown={() => setMenu(null)}>
          <div className="d3t-menu" style={{ left: menu.x, top: menu.y }} onPointerDown={(e) => e.stopPropagation()}>
            <button onClick={() => { setCurve({ row: menu.row, prop: menu.prop ?? 'position', span: menu.prop ? span(menu.row, menu.prop) : null }); setMenu(null) }}>{t('d3t.editCurve')}</button>
            {menu.row.ref?.kind === 'camera' && !isActive(c, menu.row.ref.track) && (
              <button onClick={() => { commit({ ...c, animation: { ...c.animation, activeCameraTrackId: menu.row.ref!.track.id } }); setMenu(null) }}>{t('d3t.useForExport')}</button>
            )}
            {menu.row.ref?.kind === 'character' && (
              <button onClick={() => { commit(patchTrack(c, menu.row.ref!, { autoWalk: !(menu.row.ref!.track as CharacterTrack).autoWalk })); setMenu(null) }}>
                {t((menu.row.ref.track as CharacterTrack).autoWalk ? 'd3t.autoWalkOff' : 'd3t.autoWalkOn')}
              </button>
            )}
            <button className="is-danger" onClick={() => { commit(removeTrack(c, menu.row.ref!)); setMenu(null) }}>{t('d3t.deleteTrack')}</button>
          </div>
        </div>
      )}
      {clipMenu && menuClip && (
        <ClipMenu composition={c} trackId={clipMenu.trackId} clip={menuClip} time={time} x={clipMenu.x} y={clipMenu.y} commit={commit} onClose={() => setClipMenu(null)} />
      )}
      {curve?.row.ref && (
        <div className="d3t-menu-mask" onPointerDown={() => setCurve(null)}>
          <CurveEditor
            curve={curve.span
              ? curve.row.ref.track.speedCurveSegments?.find((s) => s.propertyKey === curve.prop && sameTime(s.start, curve.span![0]) && sameTime(s.end, curve.span![1]))?.curve
              : curve.row.ref.track.speedCurve}
            onChange={(sc) => {
              const ref = rowsOf(latest.current).find((r) => r.key === curve.row.key)?.ref
              if (ref) commit(setSpeedCurve(latest.current, ref, curve.prop, curve.span, sc))
            }}
            onClose={() => setCurve(null)}
          />
        </div>
      )}
    </>
  )
}
