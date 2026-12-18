import { useEffect, useRef, useState } from 'react'

import { t } from '../platform/i18n'
import { duplicateProject, fitName, NAME_MAX, openProject, projectImages, renameProject, setCover, trashProject, type ProjectEntry } from '../canvas/projects'
import { ask } from '../ui/ask'
import { useEscape } from '../ui/escape'
import { pickFiles } from '../ui/files'
import { IconClose, IconMore, IconUndo, IconUpload } from '../ui/icons'
import '../styles/home.css'
import { Popover } from '../ui/Popover'
import { toast } from '../ui/Toast'

export const day = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const Cover = ({ src }: { src: string }) => (!src ? null : /\.(mp4|webm|mov)(&|$)/i.test(src) ? <video src={src} muted preload="metadata" /> : <img src={src} />)

function CoverPicker({ p, onDone }: { p: ProjectEntry; onDone: (changed: boolean) => void }) {
  const [images, setImages] = useState<string[] | null>(null)
  const [uploading, setUploading] = useState(false)
  useEffect(() => { void projectImages(p.id).then(setImages) }, [p.id])
  useEscape(() => onDone(false))
  const pick = (src: string | null) => void setCover(p.id, src).then(() => onDone(true))
  const upload = async () => {
    setUploading(true)
    const [file] = await pickFiles('image/*', false)
    setUploading(false)
    if (file) pick(file.url)
  }
  return (
    <div className="cr-dialog-mask" onClick={(e) => { e.stopPropagation(); onDone(false) }}>
      <div className="cr-dialog cr-cover-dialog" onClick={(e) => e.stopPropagation()}>
        <header><b>{t('home.changeCover')}</b><button onClick={() => onDone(false)}><IconClose size={16} /></button></header>
        <div className="cr-cover-grid">
          <button className="cr-cover-tile" disabled={uploading} onClick={() => void upload()}><IconUpload size={18} />{t(uploading ? 'shell.coverUploading' : 'shell.coverUpload')}</button>
          <button className={`cr-cover-tile${p.customCover ? '' : ' is-active'}`} onClick={() => pick(null)}><IconUndo size={18} />{t('shell.coverAuto')}</button>
          {images?.map((src) => <button key={src} className={p.customCover && src === p.cover ? 'is-active' : ''} onClick={() => pick(src)}><img src={src} loading="lazy" /></button>)}
        </div>
      </div>
    </div>
  )
}

interface Props { p: ProjectEntry; vertical?: boolean; onChanged: () => void }

async function duplicate(p: ProjectEntry, onChanged: () => void) {
  toast(t('home2.copying'))
  const copy = await duplicateProject(p.id, (name) => fitName(name, (base) => t('home2.copyName', base)))
  onChanged()
  if (copy && await ask({ title: t('home2.copiedTitle'), message: t('home2.copiedMessage', copy.name), confirm: t('home2.openNew'), cancel: t('home2.later') })) openProject(copy.id)
}

async function remove(p: ProjectEntry, onChanged: () => void) {
  if (await ask({ title: t('home2.deleteTitle'), message: t('home2.deleteConfirm'), confirm: t('home.delete'), danger: true })) await trashProject(p.id).then(onChanged)
}

export function ProjectCard({ p, vertical = false, onChanged }: Props) {
  const ref = useRef<HTMLButtonElement>(null)
  const [menu, setMenu] = useState(false)
  const [editing, setEditing] = useState(false)
  const [covering, setCovering] = useState(false)
  const rename = (value: string) => {
    setEditing(false)
    const name = value.trim().slice(0, NAME_MAX)
    if (name && name !== p.name) void renameProject(p.id, name).then(onChanged)
  }
  return (
    <div className={vertical ? 'cr-proj-card' : 'cr-home-card'} role="button" onClick={() => !editing && openProject(p.id)}>
      <div className={vertical ? 'cr-proj-cover' : 'cr-home-cover'}><Cover src={p.cover} /></div>
      <div className="cr-home-meta">
        {editing
          ? (
            <input
              className="cr-home-rename"
              autoFocus
              defaultValue={p.name}
              maxLength={NAME_MAX}
              onFocus={(e) => e.currentTarget.select()}
              onClick={(e) => e.stopPropagation()}
              onBlur={(e) => rename(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setEditing(false) }}
            />
          )
          : <b className="cr-home-name" onClick={(e) => { e.stopPropagation(); setEditing(true) }}>{p.name}</b>}
        <span>{day(p.created ?? p.updated)}</span>
      </div>
      <button
        ref={ref}
        className="cr-home-more"
        title={t('home.more')}
        aria-haspopup="menu"
        aria-expanded={menu}
        onClick={(e) => { e.stopPropagation(); setMenu(!menu) }}
      ><IconMore size={16} /></button>
      <Popover anchor={ref.current} open={menu} onClose={() => setMenu(false)} placement="bottom" className="cr-zoom-menu">
        <div onClick={(e) => e.stopPropagation()}>
          <button onClick={() => { setMenu(false); openProject(p.id) }}>{t('home.open')}</button>
          <button onClick={() => { setMenu(false); setEditing(true) }}>{t('home.rename')}</button>
          <button onClick={() => { setMenu(false); setCovering(true) }}>{t('home.changeCover')}</button>
          <button onClick={() => { setMenu(false); void duplicate(p, onChanged) }}>{t('home.duplicate')}</button>
          <button className="is-danger" onClick={() => { setMenu(false); void remove(p, onChanged) }}>{t('home.delete')}</button>
        </div>
      </Popover>
      {covering && <CoverPicker p={p} onDone={(changed) => { setCovering(false); if (changed) onChanged() }} />}
    </div>
  )
}
