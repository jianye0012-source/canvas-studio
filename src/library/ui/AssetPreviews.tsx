import { useState } from 'react'

import { t } from '../../platform/i18n'
import { NAME_MAX, type Draft } from '../assets'
import { IconEdit } from '../../ui/assetIcons'
import { chooseFiles, type MediaKind } from '../../ui/files'
import { IconAudio, IconClose, IconImage, IconPlay, IconPlus, IconText } from '../../ui/icons'

export const EXT_KIND: Record<string, MediaKind> = { jpg: 'image', jpeg: 'image', png: 'image', mp4: 'video', mp3: 'audio', wav: 'audio' }

export interface Upload { id: string; file: File; name: string; ext: string; status: 'uploading' | 'success' | 'error'; kind: MediaKind; url?: string }

function Thumb({ kind, src, size }: { kind: string; src?: string; size: number }) {
  if (kind === 'image' && src) return <img src={src} />
  if (kind === 'video' && src) return <><video src={src} muted preload="metadata" /><span className="cr-asset-play"><IconPlay size={size} /></span></>
  return <span className="cr-asset-icon">{kind === 'audio' ? <IconAudio size={size} /> : <IconText size={size} />}</span>
}

export function Preview({ draft, name }: { draft: Draft; name: string }) {
  return (
    <div className="cr-asset-preview">
      <figure><Thumb kind={draft.item.type} src={draft.cover} size={48} /></figure>
      <p>{name || t('massets.unnamed')}</p>
    </div>
  )
}

function InlineName({ name, onRename }: { name: string; onRename: (name: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(name)
  const done = () => {
    setEditing(false)
    const next = text.trim().slice(0, NAME_MAX)
    if (next && next !== name) onRename(next)
    else setText(name)
  }
  if (!editing) {
    return (
      <button className="cr-asset-rename" title={t('massets.rename')} onClick={() => { setText(name); setEditing(true) }}>
        <span>{name || t('massets.unnamed')}</span><IconEdit size={12} />
      </button>
    )
  }
  return (
    <input className="cr-asset-rename-input" autoFocus value={text} maxLength={NAME_MAX} onChange={(e) => setText(e.target.value)} onBlur={done}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); done() }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setText(name); setEditing(false) }
      }} />
  )
}

export function DraftGrid({ drafts, names, onRename }: { drafts: Draft[]; names: Record<string, string>; onRename: (key: string, name: string) => void }) {
  return (
    <div className="cr-asset-pane">
      <div className="cr-asset-grid">
        {drafts.map((d) => (
          <div key={d.key} className="cr-asset-cell">
            <figure><Thumb kind={d.item.type} src={d.cover} size={40} /></figure>
            <InlineName name={names[d.key] ?? d.name} onRename={(name) => onRename(d.key, name)} />
          </div>
        ))}
      </div>
      <small>{t('massets.picked', drafts.length)}</small>
    </div>
  )
}

function UploadTile({ u, onRemove, onRetry }: { u: Upload; onRemove: () => void; onRetry: () => void }) {
  return (
    <div className="cr-asset-cell cr-asset-upload">
      {u.status !== 'uploading' && <button className="cr-asset-x" onClick={onRemove}><IconClose size={10} /></button>}
      <figure>
        {u.status === 'uploading' && <span className="cr-asset-state">{t('massets.uploading')}</span>}
        {u.status === 'error' && <span className="cr-asset-state is-error">{t('massets.uploadFailed')}<button onClick={onRetry}>{t('massets.retry')}</button></span>}
        {u.status === 'success' && <Thumb kind={u.kind} src={u.url} size={32} />}
      </figure>
      <p>{u.name}{u.ext}</p>
    </div>
  )
}

export function UploadPane({ files, onFiles, onRemove, onRetry }: { files: Upload[]; onFiles: (files: File[]) => void; onRemove: (id: string) => void; onRetry: (id: string) => void }) {
  const [over, setOver] = useState(false)
  return (
    <div className="cr-asset-pane">
      <div
        className={`cr-asset-drop-area${over ? ' is-over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]) }}
      >
        <button className="cr-asset-add" onClick={() => void chooseFiles(Object.keys(EXT_KIND).map((x) => `.${x}`).join(','), true).then((l) => l.length && onFiles(l))}><IconPlus size={24} /></button>
        {files.map((u) => <UploadTile key={u.id} u={u} onRemove={() => onRemove(u.id)} onRetry={() => onRetry(u.id)} />)}
      </div>
      <div className="cr-asset-formats">
        <span>{t('massets.formats')}</span>
        <span><IconImage size={14} />jpg/jpeg/png</span>
        <span><IconPlay size={14} />mp4</span>
        <span><IconAudio size={14} />mp3</span>
      </div>
      <small>{t('massets.sizeLimit')}</small>
    </div>
  )
}
