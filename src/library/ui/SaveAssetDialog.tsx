import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../../platform/i18n'
import { uploadFile } from '../../platform/gateway/api'
import { loadAssetLibrary } from '../assetLibrary'
import { addAssets, mediaDraft, NAME_MAX, typeOfTags, type Draft } from '../assets'
import { recordUploads } from '../uploads'
import { useEscape } from '../../ui/escape'
import { kindOfFile } from '../../ui/files'
import { IconClose } from '../../ui/icons'
import { toast } from '../../ui/Toast'
import { FolderPick, TagPick } from './AssetPickers'
import { DraftGrid, EXT_KIND, Preview, UploadPane, type Upload } from './AssetPreviews'
import '../../styles/save-asset.css'

const FILE_MAX = 20 * 1024 * 1024
const TYPES = ['image/jpeg', 'image/png', 'video/mp4', 'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/wave']

let seq = 0

function admit(file: File): Upload | null {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  const kind = EXT_KIND[ext] ?? (TYPES.some((x) => file.type.startsWith(x)) ? kindOfFile(file.type) : null)
  if (!kind) {
    toast(t('massets.unsupported', file.name), true)
    return null
  }
  if (file.size > FILE_MAX) {
    toast(t('massets.tooLarge', file.name), true)
    return null
  }
  return { id: `uf-${++seq}`, file, name: file.name.replace(/\.[^.]+$/, ''), ext: file.name.match(/\.[^.]+$/)?.[0] ?? '', status: 'uploading', kind }
}

export function SaveAssetDialog({ drafts, onClose }: { drafts: Draft[]; onClose: () => void }) {
  const single = drafts.length === 1
  const [name, setName] = useState(single ? drafts[0].name : '')
  const [names, setNames] = useState<Record<string, string>>({})
  const [folder, setFolder] = useState<string | undefined>()
  const [tags, setTags] = useState<string[]>([])
  const [files, setFiles] = useState<Upload[]>([])
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  useEffect(() => { void loadAssetLibrary() }, [])

  const uploaded = files.filter((u) => u.status === 'success')
  const uploading = files.some((u) => u.status === 'uploading')
  const named = single || (!drafts.length && uploaded.length === 1)
  const ready = drafts.length > 1 || (single ? !!name.trim() : uploaded.length > 0)

  const upload = async (u: Upload) => {
    try {
      const url = await uploadFile(u.file, u.file.name)
      setFiles((list) => list.map((x) => (x.id === u.id ? { ...x, status: 'success', url } : x)))
    } catch {
      setFiles((list) => list.map((x) => (x.id === u.id ? { ...x, status: 'error' } : x)))
    }
  }
  const addFiles = (list: File[]) => {
    const fresh = list.map(admit).filter((u) => !!u)
    if (!fresh.length) return
    setFiles((old) => [...old, ...fresh])
    if (!name.trim()) setName(fresh[0].name.slice(0, NAME_MAX))
    fresh.forEach((u) => void upload(u))
  }
  const retry = (id: string) => {
    const u = files.find((x) => x.id === id)
    if (!u) return
    setFiles((list) => list.map((x) => (x.id === id ? { ...x, status: 'uploading' } : x)))
    void upload(u)
  }

  const close = () => { if (!saving && !uploading) onClose() }
  useEscape(close)

  const save = async () => {
    if (!ready || busy.current) return
    busy.current = true
    setSaving(true)
    const list = drafts.length ? drafts : uploaded.map((u) => mediaDraft(u.id, u.kind, u.url!, u.name))
    const type = typeOfTags(tags, single && drafts[0].item.type === 'audio' ? 'audio' : 'other')
    const nameOf = (d: Draft) => (named ? name.trim() || d.name : names[d.key] ?? d.name)
    try {
      await addAssets(list.map((d) => ({ name: nameOf(d), type, cover: d.cover, folder, tags: tags.length ? tags : undefined, items: [d.item] })))
      recordUploads(uploaded.map((u) => ({ url: u.url!, kind: u.kind, name: u.name })))
      toast(list.length > 1 ? t('massets.createdMany', list.length) : t('massets.created'))
      onClose()
    } catch {
      toast(t('massets.createFailed'), true)
    }
    busy.current = false
    setSaving(false)
  }

  return createPortal(
    <div className="cr-dialog-mask" onPointerDown={(e) => { if (e.target === e.currentTarget) close() }}>
      <div className={`cr-dialog cr-save-asset${single ? ' is-single' : ''}`}
        onKeyDown={(e) => {
          const tag = (e.target as HTMLElement).tagName
          if (e.key === 'Enter' && !e.shiftKey && !e.defaultPrevented && tag !== 'BUTTON' && tag !== 'TEXTAREA' && !e.nativeEvent.isComposing) { e.preventDefault(); void save() }
        }}>
        <header>{t(drafts.length ? 'massets.saveTitle' : 'massets.uploadTitle')}<button disabled={saving || uploading} onClick={close}><IconClose size={16} /></button></header>
        <div className="cr-save-asset-body">
          {single
            ? <Preview draft={drafts[0]} name={name} />
            : drafts.length
              ? <DraftGrid drafts={drafts} names={names} onRename={(key, value) => setNames({ ...names, [key]: value })} />
              : <UploadPane files={files} onFiles={addFiles} onRemove={(id) => setFiles(files.filter((u) => u.id !== id))} onRetry={retry} />}
          <div className="cr-save-asset-form">
            {named && (
              <label className="cr-subj-field">
                <span>{t('massets.name')}<i className="cr-p2-required">*</i></span>
                <div className="cr-asset-name">
                  <input value={name} maxLength={NAME_MAX} placeholder={t('massets.namePlaceholder')} onChange={(e) => setName(e.target.value.slice(0, NAME_MAX))} />
                  <small>{name.length}/{NAME_MAX}</small>
                </div>
              </label>
            )}
            <div className="cr-subj-field"><span>{t('massets.location')}</span><FolderPick value={folder} onChange={setFolder} /></div>
            <div className="cr-subj-field"><span>{t('massets.setTags')}</span><TagPick value={tags} onChange={setTags} /></div>
            <span className="cr-gen-fill" />
            <footer className="cr-subj-foot">
              <button disabled={saving || uploading} onClick={close}>{t('ask.cancel')}</button>
              <button className="is-primary" disabled={!ready || saving || uploading} onClick={() => void save()}>{t(saving ? 'massets.saving' : 'massets.save')}</button>
            </footer>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
