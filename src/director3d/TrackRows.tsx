import { useEffect, useRef, useState, type ReactNode } from 'react'

import { t } from '../platform/i18n'
import { IconChevron, IconChevronRight } from '../ui/icons'
import { PointMenu } from '../ui/Popover'
import { CurveGlyph, segmentCurve } from './CurveEditor'
import type { CharacterTrack, Composition, TrackProperty } from './model'
import { DrawMenu } from './DrawMenu'
import { sameTime } from './timeline'
import { IconDiamond, IconNext, IconPrev } from './timelineIcons'
import { PROPS, rowsOf, valueOf, type Row } from './timelineRows'
import { useTimeline } from './timelineState'
import { deleteKey, deleteProperty, keyTimes, setKey, trackFor } from './trackEdit'
import { TrackKey } from './TrackKey'
import { TrackRange } from './TrackRange'

export const LABEL_W = 400
const SEGMENT_MIN_PX = 36

interface Props {
  composition: Composition
  pps: number
  selected: string[]
  commit: (next: Composition, transient?: boolean) => void
  select: (ids: string[]) => void
  seek: (time: number) => void
}

/** Takes the focus while open so Esc closes it rather than reaching the editor, and gives the focus back on closing. */
function Mask({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const el = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    el.current?.focus()
    return () => before?.focus()
  }, [])
  const key = (e: React.KeyboardEvent) => {
    if (e.key !== 'Escape') return
    e.stopPropagation()
    onClose()
  }
  return <div ref={el} className="d3t-menu-mask" tabIndex={-1} onPointerDown={onClose} onKeyDown={key}>{children}</div>
}

export function TrackRows({ composition: c, pps, selected, commit, select, seek }: Props) {
  const { time, expanded, curve, set } = useTimeline()
  const [menu, setMenu] = useState<{ row: Row; prop: TrackProperty; x: number; y: number } | null>(null)
  const mainName = t('d3t.mainCamera')
  const width = c.animation.duration * pps
  const toggle = (key: string) => set({ expanded: expanded.includes(key) ? expanded.filter((k) => k !== key) : [...expanded, key] })
  const rows = rowsOf(c)
  const focus = rows.find((r) => r.targetId === selected[0])
  const focusKey = focus?.props.length ? focus.key : null
  const opened = useRef<string | null>(null)

  useEffect(() => {
    if (!focus) opened.current = null
    if (!focusKey || opened.current === focusKey) return
    opened.current = focusKey
    const { expanded: now, set: put } = useTimeline.getState()
    if (!now.includes(focusKey)) put({ expanded: [...now, focusKey] })
  }, [focus?.key, focusKey])

  const toggleKey = (row: Row, prop: TrackProperty) => {
    const at = row.ref ? keyTimes(row.ref, prop).find((k) => sameTime(k, time)) : undefined
    const next = at !== undefined ? deleteKey(c, row.ref!, prop, at) : setKey(c, row.targetId, [prop], time, mainName)
    commit(next)
    const trackId = trackFor(next.animation, row.targetId)?.track.id
    set({ picked: at === undefined && trackId ? { kind: 'key', trackId, prop, time } : null })
  }

  const keyProps = { composition: c, pps, commit, select, seek }

  const openCurve = (row: Row, prop: TrackProperty, span: [number, number]) => {
    const trackId = row.ref!.track.id
    const same = curve?.trackId === trackId && curve.prop === prop && sameTime(curve.span[0], span[0]) && sameTime(curve.span[1], span[1])
    select([row.targetId])
    set({ curve: same ? null : { trackId, prop, span } })
  }

  const jump = (row: Row, prop: TrackProperty, dir: 1 | -1) => {
    const times = row.ref ? keyTimes(row.ref, prop) : []
    const next = dir > 0 ? times.find((k) => k > time + 1e-3) : [...times].reverse().find((k) => k < time - 1e-3)
    if (next !== undefined) seek(next)
  }

  return (
    <>
      {rows.map((row) => {
        const open = expanded.includes(row.key) && row.props.length > 0
        const isSel = selected.includes(row.targetId)
        const all = row.ref ? [...new Set(PROPS[row.ref.kind].filter((p) => !row.held[p]).flatMap((p) => keyTimes(row.ref!, p)))].sort((a, b) => a - b) : []
        const clips = row.ref?.kind === 'character' ? (row.ref.track as CharacterTrack).motionClips : []
        return (
          <div key={row.key} className="d3t-group">
            <div className={`d3t-row d3t-track${isSel ? ' is-selected' : ''}`}>
              <div className="d3t-label" style={{ width: LABEL_W }} onClick={() => select([row.targetId])}>
                {row.props.length
                  ? <button className="d3t-chev" onClick={(e) => { e.stopPropagation(); toggle(row.key) }}>{open ? <IconChevron size={10} /> : <IconChevronRight size={10} />}</button>
                  : <span className="d3t-chev" />}
                <span className="d3t-name">{row.name}</span>
                <DrawMenu targetId={row.targetId} composition={c} commit={commit} />
              </div>
              <div className="d3t-lane" style={{ width }} onPointerDown={() => select([row.targetId])}>
                {row.ref && <TrackRange composition={c} track={row.ref} pps={pps} commit={commit} />}
                {clips.map((m) => (m.end - m.start) * pps > 0.5 && <div key={m.id} className="d3t-span" style={{ left: m.start * pps, width: Math.max(1, (m.end - m.start) * pps) }} />)}
                {!open && all.map((k) => <TrackKey key={k} track={row.ref!} prop={null} time={k} {...keyProps} />)}
              </div>
            </div>
            {open && row.props.map((prop) => {
              const held = row.held[prop]
              const times = row.ref && !held ? keyTimes(row.ref, prop) : []
              const here = times.some((k) => sameTime(k, time))
              return (
                <div key={prop} className="d3t-row d3t-prop">
                  <div className="d3t-label" style={{ width: LABEL_W }} onContextMenu={(e) => { e.preventDefault(); if (row.ref) setMenu({ row, prop, x: e.clientX, y: e.clientY }) }}>
                    <span className="d3t-prop-name">{t(`d3t.prop.${prop}`)}</span>
                    {!held && (
                      <span className="d3t-keynav">
                        <button onClick={() => jump(row, prop, -1)} aria-label={t('d3t.prevKey')}><IconPrev /></button>
                        <button className={here ? 'is-on' : ''} onClick={() => toggleKey(row, prop)} aria-label={t(here ? 'd3t.removeKey' : 'd3t.addKey')}>
                          <IconDiamond size={12} filled={here} />
                        </button>
                        <button onClick={() => jump(row, prop, 1)} aria-label={t('d3t.nextKey')}><IconNext /></button>
                      </span>
                    )}
                    <span className="d3t-value">{held ?? valueOf(row.ref, prop, time)}</span>
                  </div>
                  <div className="d3t-lane" style={{ width }} onPointerDown={() => select([row.targetId])}>
                    {times.slice(1).map((b, i) => {
                      const a = times[i]
                      if ((b - a) * pps < SEGMENT_MIN_PX) return null
                      const on = curve?.trackId === row.ref!.track.id && curve.prop === prop && sameTime(curve.span[0], a) && sameTime(curve.span[1], b)
                      return (
                        <div key={`seg-${b}`} className={`d3t-seg${on ? ' is-open' : ''}`} style={{ left: a * pps, width: (b - a) * pps }}>
                          <button className={`d3t-seg-curve${on || isSel ? ' is-on' : ''}`} title={t('d3t.editCurve')} aria-label={t('d3t.editCurve')}
                            onPointerDown={(e) => e.stopPropagation()} onClick={() => openCurve(row, prop, [a, b])}>
                            <CurveGlyph curve={segmentCurve(row.ref!, prop, [a, b])} />
                          </button>
                        </div>
                      )
                    })}
                    {times.map((k) => <TrackKey key={k} track={row.ref!} prop={prop} time={k} {...keyProps} />)}
                  </div>
                </div>
              )
            })}
          </div>
        )
      })}
      {menu && (
        <Mask onClose={() => setMenu(null)}>
          <PointMenu className="d3t-menu" x={menu.x} y={menu.y}>
            <button className="is-danger" onClick={() => { commit(deleteProperty(c, menu.row.ref!, menu.prop)); set({ picked: null }); setMenu(null) }}>{t('d3t.deleteProperty')}</button>
          </PointMenu>
        </Mask>
      )}
    </>
  )
}
