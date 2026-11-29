import { useRef, useState } from 'react'

import { t } from '../platform/i18n'
import { uuid } from '../platform/id'
import { IconSubtitle, IconText } from '../ui/icons'
import { Popover } from '../ui/Popover'
import { useEdit } from './editStore'
import { compact, round, type TextItem } from './model'
import { DEFAULT_STYLE, nextFree } from './text'

const MAX_TEXT_TRACKS = 4
export const SUBTITLE_LENGTH = 2

const KINDS = {
  text: { key: 'texts', length: 3, label: 'edit.addText', pick: 'edit.pickTextTrack', track: 'edit.textTrack', fill: 'edit.defaultText', Icon: IconText },
  subtitle: { key: 'subtitles', length: SUBTITLE_LENGTH, label: 'edit.addSubtitle', pick: 'edit.pickSubtitleTrack', track: 'edit.subtitleTrack', fill: 'edit.defaultSubtitle', Icon: IconSubtitle },
} as const

export function TrackAdd({ kind }: { kind: 'text' | 'subtitle' }) {
  const { tl, time, panel, commit, selectText } = useEdit()
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const k = KINDS[kind]
  const items = tl[k.key]
  const used = Math.max(0, ...items.map((x) => x.track + 1))
  const tracks = Array.from({ length: Math.min(MAX_TEXT_TRACKS, used + 1) }, (_, i) => i)
  const add = (track: number) => {
    const start = nextFree(items.filter((x) => x.track === track), round(time), k.length)
    const style = kind === 'text' ? DEFAULT_STYLE : items.find((x) => x.track === track)?.style ?? items[0]?.style ?? DEFAULT_STYLE
    const item: TextItem = { id: uuid(), startTime: start, endTime: round(start + k.length), text: t(k.fill), track, style }
    commit(compact({ ...tl, [k.key]: [...items, item].sort((a, b) => a.startTime - b.startTime) }))
    selectText(item.id)
    useEdit.setState({ panel: kind })
    setOpen(false)
  }
  return (
    <>
      <button ref={ref} title={t(k.label)} className={panel === kind || open ? 'is-active' : ''} onClick={() => (items.length ? setOpen(!open) : add(0))}><k.Icon size={16} /></button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-zoom-menu cr-tl-track-menu">
        <h5>{t(k.pick)}</h5>
        {tracks.map((i) => <button key={i} onClick={() => add(i)}>{t(k.track, i + 1)}</button>)}
      </Popover>
    </>
  )
}
