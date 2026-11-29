import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../../platform/i18n'
import { coverOf, createTemplate, loadTemplates, MAX_TAGS, updateTemplate, useTemplates } from '../templates'
import { pickFiles } from '../../ui/files'
import { IconClose, IconPlus, IconUpload } from '../../ui/icons'
import { toast } from '../../ui/Toast'
import '../../styles/generation.css'

type Tab = 'create' | 'update'

function CreateForm({ groupId, onDone }: { groupId: string; onDone: () => void }) {
  const [cover, setCover] = useState(() => coverOf(groupId))
  const [name, setName] = useState(t('presets.defaultName'))
  const [tags, setTags] = useState<string[]>([])
  const [tag, setTag] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const addTag = () => {
    const v = tag?.trim()
    if (v && !tags.includes(v)) setTags([...tags, v])
    setTag(null)
  }
  const submit = async () => {
    if (!name.trim()) return toast(t('presets.nameRequired'), true)
    setBusy(true)
    try {
      await createTemplate(groupId, { name: name.trim(), tags, note: note.trim(), cover })
      toast(t('presets.created'))
      onDone()
    } catch {
      toast(t('presets.createFailed'), true)
      setBusy(false)
    }
  }
  return (
    <>
      <div className="cr-preset-form">
        <div className="cr-preset-field">
          <span>{t('presets.cover')}</span>
          <div className="cr-preset-cover">
            {cover && <img src={cover} alt="" />}
            <button onClick={() => void pickFiles('image/*', false).then(([p]) => p && setCover(p.url))}><IconUpload size={14} />{t('presets.changeCover')}</button>
          </div>
        </div>
        <div className="cr-preset-fields">
          <label className="cr-preset-field">
            <span>{t('presets.name')}</span>
            <input value={name} placeholder={t('presets.namePlaceholder')} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="cr-preset-field">
            <span>{t('presets.tags')}<small>{tags.length}/{MAX_TAGS}</small></span>
            <div className="cr-preset-tags">
              {tags.map((x) => <span key={x} className="cr-preset-tag">{x}<button onClick={() => setTags(tags.filter((y) => y !== x))}><IconClose size={12} /></button></span>)}
              {tag !== null
                ? (
                  <input
                    autoFocus
                    className="cr-preset-tag-input"
                    value={tag}
                    onChange={(e) => setTag(e.target.value)}
                    onBlur={addTag}
                    onKeyDown={(e) => { if (e.key === 'Enter') addTag(); if (e.key === 'Escape') setTag(null) }}
                  />
                )
                : tags.length < MAX_TAGS && <button className="cr-preset-add-tag" onClick={() => setTag('')}><IconPlus size={14} />{t('presets.addTag')}</button>}
            </div>
          </div>
          <label className="cr-preset-field is-grow">
            <span>{t('presets.note')}</span>
            <textarea value={note} placeholder={t('presets.notePlaceholder')} onChange={(e) => setNote(e.target.value)} />
          </label>
        </div>
      </div>
      <footer><button className="cr-preset-submit" disabled={busy || !name.trim()} onClick={() => void submit()}>{t('presets.create')}</button></footer>
    </>
  )
}

function UpdateForm({ groupId, current, onDone }: { groupId: string; current?: string; onDone: () => void }) {
  const { list, loaded } = useTemplates()
  const [picked, setPicked] = useState(current ?? '')
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    setBusy(true)
    try {
      await updateTemplate(picked, groupId)
      toast(t('presets.updated'))
      onDone()
    } catch {
      toast(t('presets.updateFailed'), true)
      setBusy(false)
    }
  }
  return (
    <>
      <div className="cr-preset-pick">
        {!loaded ? <div className="cr-preset-empty">{t('presets.loading')}</div>
          : !list.length ? <div className="cr-preset-empty">{t('presets.none')}</div>
            : (
              <div className="cr-preset-grid">
                {list.map((x) => (
                  <button key={x.id} className={`cr-preset-card${picked === x.id ? ' is-picked' : ''}`} onClick={() => setPicked(x.id)}>
                    <span className="cr-preset-thumb">{x.cover && <img src={x.cover} alt="" />}</span>
                    <span className="cr-preset-name">{x.name}</span>
                  </button>
                ))}
              </div>
            )}
      </div>
      <footer><button className="cr-preset-submit" disabled={busy || !list.some((x) => x.id === picked)}onClick={() => void submit()}>{t('presets.confirm')}</button></footer>
    </>
  )
}

export function PresetDialog({ groupId, current, onClose }: { groupId: string; current?: string; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>(current ? 'update' : 'create')
  useEffect(() => { void loadTemplates() }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onClose])
  return createPortal(
    <div className="cr-dialog-mask" onClick={onClose}>
      <div className="cr-dialog cr-preset-dialog" onClick={(e) => e.stopPropagation()}>
        <header>
          <div className="cr-preset-tabs">
            {(['create', 'update'] as const).map((k) => <button key={k} className={tab === k ? 'is-active' : ''} onClick={() => setTab(k)}>{t(`presets.tab.${k}`)}</button>)}
          </div>
          <button onClick={onClose}><IconClose size={18} /></button>
        </header>
        {tab === 'create' ? <CreateForm groupId={groupId} onDone={onClose} /> : <UpdateForm groupId={groupId} current={current} onDone={onClose} />}
      </div>
    </div>,
    document.body,
  )
}
