import { useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../../platform/i18n'
import { addAssetFolder, addAssetTag, canNest, folderPath, TAG_MAX, tagClash, tagLabel, tagList, useAssetLibrary } from '../assetLibrary'
import { NAME_MAX } from '../assets'
import { IconFolder } from '../../ui/assetIcons'
import { IconCheck, IconChevron, IconClose, IconPlus } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { useEscape } from '../../ui/escape'
import { toast } from '../../ui/Toast'

const ROOT = ''
const FOLDER_MAX = 20

function NewFolder({ parent, depth, onDone }: { parent: string; depth: number; onDone: () => void }) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const create = async () => {
    if (!name.trim()) return toast(t('massets.folderRequired'), true)
    setBusy(true)
    try {
      await addAssetFolder(name.trim(), parent || undefined)
      toast(t('massets.folderCreated'))
      onDone()
    } catch {
      toast(t('massets.folderFailed'), true)
    }
    setBusy(false)
  }
  return (
    <div className="cr-asset-newfolder" style={{ paddingLeft: 30 + depth * 16 }}>
      <input autoFocus value={name} maxLength={NAME_MAX} disabled={busy} placeholder={t('massets.folderPlaceholder')}
        onChange={(e) => setName(e.target.value.slice(0, NAME_MAX))}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); void create() } }} />
      <button disabled={busy} onClick={onDone}>{t('ask.cancel')}</button>
      <button disabled={busy} onClick={() => void create()}>{t(busy ? 'massets.creating' : 'massets.save')}</button>
    </div>
  )
}

export function FolderPick({ value, onChange }: { value: string | undefined; onChange: (id: string | undefined) => void }) {
  const folders = useAssetLibrary((s) => s.folders)
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [shut, setShut] = useState<string[]>([])
  const [adding, setAdding] = useState<string | null>(null)
  const label = [t('massets.rootFolder'), ...folderPath(value).map((f) => f.name || t('massets.unnamed'))].join(' / ')
  const pick = (id: string) => { onChange(id || undefined); setOpen(false) }
  const row = (id: string, name: string, depth: number): ReactNode => {
    const kids = folders.filter((f) => (f.parent ?? ROOT) === id && id !== f.id)
    const folded = shut.includes(id)
    return (
      <div key={id || 'root'}>
        <div className={`cr-asset-folder${(value ?? ROOT) === id ? ' is-active' : ''}`} style={{ paddingLeft: 8 + depth * 16 }}>
          <button className="cr-asset-fold" disabled={!kids.length} onClick={() => setShut(folded ? shut.filter((x) => x !== id) : [...shut, id])}>
            {kids.length > 0 && <span className={folded ? 'is-folded' : ''}><IconChevron size={10} /></span>}
          </button>
          <button className="cr-asset-folder-name" onClick={() => pick(id)}><IconFolder size={14} /><span>{name || t('massets.unnamed')}</span></button>
          {canNest(id || undefined) && (
            <button className="cr-asset-folder-add" title={t('massets.addFolderUnder', name || t('massets.unnamed'))} onClick={() => { setShut(shut.filter((x) => x !== id)); setAdding(id) }}>
              <IconPlus size={12} />
            </button>
          )}
          {(value ?? ROOT) === id && <IconCheck size={14} />}
        </div>
        {adding === id && <NewFolder parent={id} depth={depth} onDone={() => setAdding(null)} />}
        {!folded && kids.map((f) => row(f.id, f.name, depth + 1))}
      </div>
    )
  }
  return (
    <>
      <button ref={ref} className="cr-asset-select" onClick={() => setOpen(!open)}><span>{label}</span><IconChevron size={10} /></button>
      <Popover anchor={ref.current} open={open} onClose={() => { setOpen(false); setAdding(null) }} placement="bottom" className="cr-asset-drop">
        <div className="cr-asset-drop-head">{t('massets.library')}</div>
        {row(ROOT, t('massets.rootFolder'), 0)}
      </Popover>
    </>
  )
}

export function FolderDialog({ onSubmit, onClose }: { onSubmit: (name: string) => Promise<void>; onClose: () => void }) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const ready = !!name.trim() && !busy
  const submit = async () => {
    if (!ready) return
    setBusy(true)
    await onSubmit(name.trim()).finally(() => setBusy(false))
  }
  useEscape(() => { if (!busy) onClose() })
  return createPortal(
    <div className="cr-ask-mask">
      <div className="cr-ask-dialog cr-folder-dialog" role="dialog">
        <header><b>{t('massets.newFolder')}</b><button title={t('ask.cancel')} disabled={busy} onClick={onClose}><IconClose size={16} /></button></header>
        <label className="cr-folder-field">
          <span>{t('massets.folderName')} <em>*</em></span>
          <span className="cr-folder-input">
            <input autoFocus value={name} maxLength={FOLDER_MAX} disabled={busy} placeholder={t('massets.folderPlaceholder')}
              onChange={(e) => setName(e.target.value.slice(0, FOLDER_MAX))}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) void submit() }} />
            <small>{name.length}/{FOLDER_MAX}</small>
          </span>
        </label>
        <footer>
          <button disabled={busy} onClick={onClose}>{t('ask.cancel')}</button>
          <button className="is-primary" disabled={!ready} onClick={() => void submit()}>{t('massets.save')}</button>
        </footer>
      </div>
    </div>,
    document.body,
  )
}

export function NewTag({ onCreate, onDone }: { onCreate: (name: string) => void; onDone: () => void }) {
  const [name, setName] = useState('')
  const create = async () => {
    const tag = name.trim().slice(0, TAG_MAX)
    if (!tag) return onDone()
    const clash = tagClash(tag)
    if (clash) return toast(tagLabel(clash) === tag ? t('massets.tagExists') : t('massets.tagSameAs', tagLabel(clash)), true)
    await addAssetTag(tag)
    onCreate(tag)
    onDone()
  }
  return (
    <div className="cr-asset-newtag">
      <input autoFocus aria-label={t('massets.newTag')} value={name} maxLength={TAG_MAX} onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void create() } }} />
      <button aria-label={t('massets.save')} onClick={() => void create()}><IconCheck size={14} /></button>
      <button aria-label={t('ask.cancel')} onClick={onDone}><IconClose size={12} /></button>
    </div>
  )
}

export function TagPick({ value, onChange }: { value: string[]; onChange: (tags: string[]) => void }) {
  useAssetLibrary((s) => s.tags)
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [adding, setAdding] = useState(false)
  const toggle = (tag: string) => onChange(value.includes(tag) ? value.filter((x) => x !== tag) : [...value, tag])
  return (
    <>
      <button ref={ref} className={`cr-asset-select${value.length ? '' : ' is-empty'}`} onClick={() => setOpen(!open)}>
        <span>{value.length ? value.map(tagLabel).join('、') : t('massets.pickTag')}</span><IconChevron size={10} />
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => { setOpen(false); setAdding(false) }} placement="bottom" className="cr-asset-drop">
        <div className="cr-asset-drop-head">{t('massets.tags')}<button aria-label={t('massets.newTag')} onClick={() => setAdding(true)}><IconPlus size={14} /></button></div>
        {adding && <NewTag onCreate={(tag) => onChange([...value, tag])} onDone={() => setAdding(false)} />}
        {tagList().map((tag) => <button key={tag} className="cr-asset-tag" onClick={() => toggle(tag)}><span>{tagLabel(tag)}</span>{value.includes(tag) && <IconCheck size={13} />}</button>)}
      </Popover>
    </>
  )
}
