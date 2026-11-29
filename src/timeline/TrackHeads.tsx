import { useRef, type ReactNode } from 'react'

import { t } from '../platform/i18n'
import { IconEye, IconEyeOff, IconGrip, IconSound, IconSoundOff } from '../ui/icons'
import { useEdit } from './editStore'
import type { Timeline } from './model'
import type { Row } from './Tracks'

type Flags = 'videoAudioMutedPerTrack' | 'videoTrackHiddenPerTrack' | 'audioTrackMutedPerTrack' | 'audioTrackHiddenPerTrack' | 'textTrackHiddenPerTrack' | 'subtitleTrackHiddenPerTrack'

const TEXT = {
  text: { key: 'texts', hidden: 'textTrackHiddenPerTrack', label: 'edit.textTrack' },
  subtitle: { key: 'subtitles', hidden: 'subtitleTrackHiddenPerTrack', label: 'edit.subtitleTrack' },
} as const

function reorder(tl: Timeline, kind: 'text' | 'subtitle', order: number[], from: number, to: number): Timeline {
  const { key, hidden } = TEXT[kind]
  const next = order.filter((i) => i !== from)
  next.splice(next.indexOf(to) + (order.indexOf(from) < order.indexOf(to) ? 1 : 0), 0, from)
  const flags = tl[hidden] ?? []
  return { ...tl, [key]: tl[key].map((x) => ({ ...x, track: next.indexOf(x.track) })), [hidden]: next.map((i) => !!flags[i]) }
}

export function TrackHeads({ rows, width, ruler }: { rows: Row[]; width: number; ruler: number }) {
  const { tl, selectedText, commit } = useEdit()
  const grab = useRef<Row | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const active = [...tl.texts.map((x) => ({ ...x, kind: 'text' })), ...tl.subtitles.map((x) => ({ ...x, kind: 'subtitle' }))].find((x) => x.id === selectedText)

  const toggle = (key: Flags, index: number) => {
    const list = [...(tl[key] ?? [])]
    list[index] = !list[index]
    if (key === 'videoTrackHiddenPerTrack' && list.filter((v, i) => !v && i < tl.videoTrackCount).length === 0) return
    commit({ ...tl, [key]: list })
  }

  const flag = (key: Flags, index: number, title: string, on: boolean, icons: [ReactNode, ReactNode]) => (
    <button title={title} className={on ? 'is-off' : ''} onClick={() => toggle(key, index)}>{on ? icons[1] : icons[0]}</button>
  )
  const eye = (key: Flags, index: number, title: string) => flag(key, index, title, !!tl[key]?.[index], [<IconEye size={14} />, <IconEyeOff size={14} />])
  const sound = (key: Flags, index: number, title: string) => flag(key, index, title, !!tl[key]?.[index], [<IconSound size={14} />, <IconSoundOff size={14} />])

  const drop = (y: number) => {
    const from = grab.current
    grab.current = null
    const el = [...box.current!.querySelectorAll<HTMLElement>('[data-head]')].find((x) => { const b = x.getBoundingClientRect(); return y >= b.top && y < b.bottom })
    const to = rows.find((r) => r.key === el?.dataset.head)
    if (!from || !to || to.kind !== from.kind || to.index === from.index || (from.kind !== 'text' && from.kind !== 'subtitle')) return
    commit(reorder(tl, from.kind, rows.filter((r) => r.kind === from.kind).map((r) => r.index), from.index, to.index))
  }

  const head = (r: Row) => {
    if (r.kind === 'text' || r.kind === 'subtitle') {
      const k = TEXT[r.kind]
      const many = rows.filter((x) => x.kind === r.kind).length > 1
      return (
        <>
          {many && (
            <button
              className="cr-tl-grip"
              title={t('edit.reorderTrack')}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); grab.current = r }}
              onPointerUp={(e) => drop(e.clientY)}
            >
              <IconGrip size={14} />
            </button>
          )}
          <button disabled title={t(k.label, r.index + 1)}><IconSoundOff size={14} /></button>
          {eye(k.hidden, r.index, t('edit.toggleTrack', t(k.label, r.index + 1)))}
        </>
      )
    }
    if (r.kind === 'video') {
      return (
        <>
          {eye('videoTrackHiddenPerTrack', r.index, t('edit.hideTrack'))}
          {sound('videoAudioMutedPerTrack', r.index, t('edit.muteVideoTrack'))}
        </>
      )
    }
    return (
      <>
        {eye('audioTrackHiddenPerTrack', r.index, t('edit.toggleTrack', t('edit.audioTrack', r.index + 1)))}
        {sound('audioTrackMutedPerTrack', r.index, t('edit.muteAudioTrack', r.index + 1))}
      </>
    )
  }

  return (
    <div className="cr-tl-heads" ref={box} style={{ width }}>
      <div style={{ height: ruler }} />
      {rows.map((r) => (
        <div key={r.key} data-head={r.key} className={`cr-tl-head${active && active.kind === r.kind && active.track === r.index ? ' is-active' : ''}`} style={{ height: r.height }}>{head(r)}</div>
      ))}
    </div>
  )
}
