import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { download } from '../../platform/download'
import { t } from '../../platform/i18n'
import { IconChevronRight, IconClose, IconDownload, IconPlus, IconTrash, KIND_ICONS } from '../../ui/icons'
import type { HistoryEntry } from '../library'

const STARS = [1, 2, 3, 4, 5]

type Viewed = Pick<HistoryEntry, 'src' | 'kind' | 'name'> & { prompt?: string }

interface Props<E extends Viewed> {
  list: E[]
  first: string
  ratingOf?: (e: E) => number
  onRate?: (e: E, rating: number) => void
  facts?: (e: E) => string
  addLabel: string
  onSave: (e: E) => void
  onAdd: (e: E) => void
  onDelete: (e: E) => void
  onClose: () => void
}

export function HistoryViewer<E extends Viewed>({ list, first, ratingOf, onRate, facts, addLabel, onSave, onAdd, onDelete, onClose }: Props<E>) {
  const [src, setSrc] = useState(first)
  const at = list.findIndex((e) => e.src === src)
  const entry = list[at]
  const step = (by: number) => { if (list[at + by]) setSrc(list[at + by].src) }

  useEffect(() => { if (!entry) onClose() }, [entry, onClose])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') onClose()
      else step(e.key === 'ArrowLeft' ? -1 : 1)
    }
    document.addEventListener('keydown', key, true)
    return () => document.removeEventListener('keydown', key, true)
  })
  if (!entry) return null
  const rating = ratingOf?.(entry) ?? 0
  return createPortal(
    <div className="cr-lightbox cr-hist-view" onClick={onClose}>
      <figure onClick={(e) => e.stopPropagation()}>
        {entry.kind === 'video'
          ? <video key={entry.src} src={entry.src} controls autoPlay loop />
          : entry.kind === 'audio'
            ? <div className="cr-hist-view-audio"><KIND_ICONS.audio size={40} /><audio key={entry.src} src={entry.src} controls autoPlay /></div>
            : <img src={entry.src} draggable={false} />}
        <figcaption>
          <b title={entry.prompt || entry.name}>{entry.name}</b>
          {facts && <small>{facts(entry)}</small>}
          {onRate && (
            <span className="cr-hist-view-stars">
              {STARS.map((v) => <button key={v} className={v <= rating ? 'is-on' : ''} title={t('hist.rate')} onClick={() => onRate(entry, v === rating ? 0 : v)}>★</button>)}
            </span>
          )}
          <span className="cr-gen-fill" />
          <button onClick={() => onSave(entry)}>{t('hist.save')}</button>
          <button onClick={() => onAdd(entry)}><IconPlus size={14} />{addLabel}</button>
          <button title={t('tools.download')} onClick={() => download(entry.src)}><IconDownload size={14} /></button>
          <button className="is-danger" title={t('home.delete')} onClick={() => onDelete(entry)}><IconTrash size={14} /></button>
        </figcaption>
      </figure>
      {list[at - 1] && <button className="cr-lightbox-step is-prev" onClick={(e) => { e.stopPropagation(); step(-1) }}><IconChevronRight size={22} /></button>}
      {list[at + 1] && <button className="cr-lightbox-step" onClick={(e) => { e.stopPropagation(); step(1) }}><IconChevronRight size={22} /></button>}
      <button className="cr-lightbox-close" onClick={onClose}><IconClose size={22} /></button>
    </div>,
    document.body,
  )
}
