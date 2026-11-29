import { useEffect, useRef, useState } from 'react'

import { t } from '../../platform/i18n'
import { deletePreset, presetsFor, savePreset, usePresets, type OpeningPreset } from '../presets'
import type { Tab } from '../store'
import { ask } from '../../ui/ask'
import { pickFiles } from '../../ui/files'
import { IconClose, IconMore, IconPencil, IconPlus, IconTrash, IconUpload } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { toast } from '../../ui/Toast'
import { IconRename } from './icons'

interface Draft { id?: string; name: string; content: string; refs: string[] }

const failed = (e: unknown) => toast(e instanceof Error ? e.message : t('op.generateFailed'), true)

const save = (type: Tab, part: Draft) => savePreset(type, part).then((id) => { toast(t('op.presetSaved')); return id }, (e: unknown) => { failed(e); return null })

function CustomForm({ type, editing, anchor, onClose, onSaved }: { type: Tab; editing: OpeningPreset | null; anchor: HTMLElement | null; onClose: () => void; onSaved: (id: string) => void }) {
  const [draft, setDraft] = useState<Draft>({ name: editing?.name ?? '', content: editing?.content ?? '', refs: editing?.refs ?? [] })
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const ready = !!draft.content.trim() && !uploading && !saving
  const kind = type === 'design' ? 'Style' : 'Motion'
  const upload = async () => {
    setUploading(true)
    const [picked] = await pickFiles('image/*', false)
    if (picked) setDraft((d) => ({ ...d, refs: [...d.refs, picked.url].slice(0, 3) }))
    setUploading(false)
  }
  const submit = async () => {
    if (!ready) return
    setSaving(true)
    const id = await save(type, { id: editing?.id, name: draft.name.trim() || draft.content.trim().slice(0, 8), content: draft.content.trim(), refs: draft.refs })
    setSaving(false)
    if (!id) return
    onSaved(id)
    onClose()
  }
  return (
    <Popover anchor={anchor} open onClose={onClose} placement="top" className="cr-op-custom">
      <div className="cr-op-custom-name">
        <input
          aria-label={t('op.customNameLabel')}
          value={draft.name}
          maxLength={20}
          placeholder={t(`op.custom${kind}NamePlaceholder`)}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        />
      </div>
      <div className="cr-op-custom-body">
        {draft.refs.length > 0 && (
          <div className="cr-op-custom-refs">
            {draft.refs.map((src) => (
              <div key={src}>
                <img src={src} alt="" />
                <button aria-label={t('home.delete')} onClick={() => setDraft({ ...draft, refs: draft.refs.filter((r) => r !== src) })}><IconClose size={10} /></button>
              </div>
            ))}
          </div>
        )}
        <textarea
          autoFocus
          rows={2}
          maxLength={500}
          value={draft.content}
          placeholder={t(`op.custom${kind}Placeholder`)}
          onChange={(e) => setDraft({ ...draft, content: e.target.value })}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void submit() }}
        />
      </div>
      <div className="cr-op-custom-foot">
        {type === 'design' ? (
          <button className="cr-op-round" title={t('op.uploadLocal')} disabled={uploading || draft.refs.length >= 3} onClick={() => void upload()}>
            {uploading ? <span className="cr-spinner cr-spinner-sm" /> : <IconUpload size={18} />}
          </button>
        ) : <span />}
        <div>
          {editing && <button className="cr-op-pill" onClick={onClose}>{t('ask.cancel')}</button>}
          <button className="cr-op-pill is-primary" disabled={!ready} onClick={() => void submit()}>{t(editing ? 'op.save' : 'op.create')}</button>
        </div>
      </div>
    </Popover>
  )
}

function More({ preset, onEdit, onRename }: { preset: OpeningPreset; onEdit: () => void; onRename: () => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const kind = preset.type === 'design' ? 'Style' : 'Motion'
  const remove = async () => {
    setOpen(false)
    if (await ask({ title: t('op.versionDeleteTitle'), message: t('op.versionDeleteMessage'), confirm: t('home.delete'), danger: true })) {
      await deletePreset(preset.id).then(() => toast(t('op.presetDeleted')), failed)
    }
  }
  return (
    <>
      <button ref={ref} className={`cr-op-tile-more${open ? ' is-open' : ''}`} aria-label={t('op.more')} onClick={(e) => { e.stopPropagation(); setOpen(!open) }}><IconMore size={16} /></button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} placement="bottom" className="cr-op-menu">
        <button onClick={() => { setOpen(false); onEdit() }}><IconPencil />{t(`op.edit${kind}`)}</button>
        <button onClick={() => { setOpen(false); onRename() }}><IconRename />{t('op.rename')}</button>
        <button className="is-danger" onClick={() => void remove()}><IconTrash size={18} />{t(`op.delete${kind}`)}</button>
      </Popover>
    </>
  )
}

function Tile({ preset, selected, onPick, onEdit }: { preset: OpeningPreset; selected: boolean; onPick: () => void; onEdit: (el: HTMLElement) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(preset.name)
  const custom = !preset.official
  useEffect(() => setName(preset.name), [preset.name])
  const rename = () => {
    setRenaming(false)
    if (name.trim() && name.trim() !== preset.name) void save(preset.type, { ...preset, name: name.trim() })
  }
  return (
    <div ref={ref} role="button" tabIndex={0} className={`cr-op-tile${selected ? ' is-selected' : ''}`} onClick={onPick} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onPick() }}>
      <div className="cr-op-tile-cover">
        {preset.refs[0] ? <img src={preset.refs[0]} alt="" draggable={false} /> : <span className={`cr-op-cover is-${preset.type}-${preset.official ? preset.id : 'custom'}`}>{preset.name}</span>}
        {custom && <More preset={preset} onEdit={() => onEdit(ref.current!)} onRename={() => setRenaming(true)} />}
      </div>
      {renaming ? (
        <input
          autoFocus
          className="cr-op-tile-rename"
          value={name}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => setName(e.target.value)}
          onBlur={rename}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') rename(); if (e.key === 'Escape') { setName(preset.name); setRenaming(false) } }}
        />
      ) : (
        <span className="cr-op-tile-name" onDoubleClick={(e) => { if (custom) { e.stopPropagation(); setRenaming(true) } }}>{preset.name}</span>
      )}
    </div>
  )
}

export function PresetGrid({ type, selected, onSelect, disabled }: { type: Tab; selected: string; onSelect: (id: string) => void; disabled?: boolean }) {
  const custom = usePresets((s) => s.custom)
  const presets = presetsFor(type, custom)
  const addRef = useRef<HTMLButtonElement>(null)
  const [form, setForm] = useState<{ anchor: HTMLElement; editing: OpeningPreset | null } | null>(null)
  const current = presets.some((p) => p.id === selected) ? selected : 'default'
  return (
    <div className={`cr-op-grid${disabled ? ' is-disabled' : ''}`}>
      {presets.map((p) => <Tile key={p.id} preset={p} selected={p.id === current} onPick={() => onSelect(p.id)} onEdit={(anchor) => setForm({ anchor, editing: p })} />)}
      <button ref={addRef} className="cr-op-tile is-add" onClick={() => setForm({ anchor: addRef.current!, editing: null })}>
        <div className="cr-op-tile-cover"><IconPlus size={30} /></div>
        <span className="cr-op-tile-name">{t(type === 'design' ? 'op.customStyle' : 'op.customMotion')}</span>
      </button>
      {form && <CustomForm key={form.editing?.id ?? 'new'} type={type} editing={form.editing} anchor={form.anchor} onClose={() => setForm(null)} onSaved={onSelect} />}
    </div>
  )
}
