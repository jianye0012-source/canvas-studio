import { useRef, useState } from 'react'

import { t } from '../../platform/i18n'
import { formOf, LIMITS, MAX_BYTES, metaForm, PRIMARY, saveSkillFolder, skillFiles, TYPES, useSkills, type Draft, type EditTarget, type SkillFile, type SkillForm } from '../skills'
import { ask } from '../../ui/ask'
import { IconChevron, IconClose } from '../../ui/icons'
import { SkillFilesField } from './SkillFilesField'
import { toast } from '../../ui/Toast'

type Errors = Partial<Record<keyof SkillForm | 'files', string>>
const TEXT_KEYS = ['name', 'description', 'use_scenario', 'how_to_use', 'output'] as const
type TextKey = (typeof TEXT_KEYS)[number]

const draftTarget = (draft: Draft) => useSkills.getState().mine.find((s) => s.id === draft.meta.updates) ?? null

export function validate(form: SkillForm, files: SkillFile[]): Errors {
  const e: Errors = {}
  if (!form.name.trim()) e.name = t('skills.err.name')
  if (!form.description.trim()) e.description = t('skills.err.description')
  if (!files.length) e.files = t('skills.err.noFiles')
  else if (!files.some((f) => f.path === PRIMARY)) e.files = t('skills.err.primary')
  else if (files.some((f) => !f.content.trim())) e.files = t('skills.err.emptyFile')
  else if (new Blob(files.map((f) => f.content)).size > MAX_BYTES) e.files = t('skills.maxSize', MAX_BYTES / 1048576)
  for (const k of ['use_scenario', 'how_to_use', 'output'] as const) {
    if (!form[k].trim()) e[k] = t(`skills.err.${k}`)
    else if (form[k].length > LIMITS[k]) e[k] = t(`skills.err.${k}Limit`, LIMITS[k])
  }
  return e
}

const brief = (form: SkillForm) => [
  `Skill name: ${form.name}`,
  `One-line intro: ${form.description}`,
  `Use case: ${form.use_scenario}`,
  `How to use: ${form.how_to_use}`,
  `Output: ${form.output}`,
  `Result type: ${form.type}`,
].filter((line) => !line.endsWith(': ')).join('\n')

function TextField({ k, form, error, multiline, onChange }: { k: TextKey; form: SkillForm; error?: string; multiline?: boolean; onChange: (k: TextKey, v: string) => void }) {
  const [focus, setFocus] = useState(false)
  const composing = useRef(false)
  const max = LIMITS[k]
  const value = form[k]
  const set = (v: string) => onChange(k, composing.current ? v : v.slice(0, max))
  const props = {
    value,
    placeholder: t(`skills.ph.${k}`),
    onFocus: () => setFocus(true),
    onBlur: () => setFocus(false),
    onCompositionStart: () => { composing.current = true },
    onCompositionEnd: (e: React.CompositionEvent<HTMLInputElement | HTMLTextAreaElement>) => { composing.current = false; onChange(k, e.currentTarget.value.slice(0, max)) },
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(e.target.value),
  }
  return (
    <label className={`cr-skill-input${error ? ' is-error' : ''}`}>
      <span>{t(`skills.field.${k}`)}<em> *</em></span>
      <div>
        {multiline ? <textarea rows={3} {...props} /> : <input {...props} />}
        {focus && <small className={value.length > max ? 'is-over' : ''}>{value.length}/{max}</small>}
      </div>
      {error && <span className="cr-skill-error">{error}</span>}
    </label>
  )
}

export function SkillEditor({ target }: { target: EditTarget }) {
  const { skill, copy, draft } = target
  const own = draft ? draftTarget(draft) : skill && !skill.builtin && !copy ? skill : null
  const online = own ? Object.fromEntries(skillFiles(own).map((f) => [f.path, f.content])) : undefined
  const [form, setForm] = useState<SkillForm>(() => (draft ? metaForm(draft.meta) : formOf(skill)))
  const [files, setFiles] = useState<SkillFile[]>(() => (draft ? draft.files : skill ? skillFiles(skill) : [{ path: PRIMARY, content: '' }]))
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState<'save' | 'copy' | null>(null)
  const dirty = useRef(false)
  const close = () => useSkills.setState({ editing: null })
  const tryClose = async () => {
    if (saving) return
    if (dirty.current && !await ask({ title: t('skills.closeTitle'), message: t('skills.closeMessage') })) return
    close()
  }
  const set = (k: keyof SkillForm, v: string) => {
    dirty.current = true
    setForm((f) => ({ ...f, [k]: v }))
    setErrors((e) => ({ ...e, [k]: undefined }))
  }
  const setAll = (next: SkillFile[]) => {
    dirty.current = true
    setFiles(next)
    setErrors((e) => ({ ...e, files: undefined }))
  }
  const fill = (meta: Record<string, string>) => {
    const m = metaForm(meta)
    setForm((f) => ({ ...f, ...Object.fromEntries(TEXT_KEYS.filter((k) => !f[k].trim() && m[k]).map((k) => [k, m[k]])), type: meta.type ? m.type : f.type }))
  }
  const save = async (as: 'save' | 'copy') => {
    if (saving) return
    const e = validate(form, files)
    setErrors(e)
    if (Object.values(e).some(Boolean)) return toast(t('skills.fillRequired'), true)
    const suffix = t('skills.copySuffix')
    const name = as === 'copy' ? `${form.name.trim().slice(0, LIMITS.name - suffix.length)}${suffix}` : form.name.trim()
    setSaving(as)
    try {
      const ref = await saveSkillFolder(as === 'save' && own ? own.id : null, { ...form, name }, files.map((f) => ({ ...f, content: f.content.trim() })))
      toast(t(as === 'save' && own ? 'skills.updated' : 'skills.created'))
      useSkills.setState((s) => (draft ? { editing: null, saved: { ...s.saved, [draft.key]: ref } } : { editing: null, detail: ref }))
    } catch (err) {
      toast(err instanceof Error ? err.message : t('skills.operationFailed'), true)
    } finally {
      setSaving(null)
    }
  }
  return (
    <div className="cr-dialog-mask" onClick={() => void tryClose()}>
      <div className="cr-skill-modal cr-skill-edit" onClick={(e) => e.stopPropagation()}>
        <header>
          <b>{t(draft ? 'skills.draftTitle' : own ? 'skills.updateTitle' : 'skills.createTitle')}</b>
          <span className="cr-gen-fill" />
          <button title={t('skills.close')} disabled={!!saving} onClick={() => void tryClose()}><IconClose size={16} /></button>
        </header>
        <div className="cr-skill-edit-body">
          <TextField k="name" form={form} error={errors.name} onChange={set} />
          <TextField k="description" form={form} error={errors.description} onChange={set} />
          <SkillFilesField
            label={t('skills.field.content')}
            files={files}
            onChange={setAll}
            onMeta={fill}
            context={brief(form)}
            online={online}
            defaultMode={draft && online ? 'diff' : 'preview'}
            error={errors.files}
          />
          <TextField k="use_scenario" form={form} error={errors.use_scenario} multiline onChange={set} />
          <TextField k="how_to_use" form={form} error={errors.how_to_use} multiline onChange={set} />
          <TextField k="output" form={form} error={errors.output} multiline onChange={set} />
          <label className="cr-skill-input">
            <span>{t('skills.field.type')}</span>
            <div className="cr-skill-select">
              <select value={form.type} onChange={(e) => set('type', e.target.value)}>
                {TYPES.map((k) => <option key={k} value={k}>{t(`skills.type.${k}`)}</option>)}
              </select>
              <IconChevron size={14} />
            </div>
          </label>
        </div>
        <footer>
          <button className="cr-btn" disabled={!!saving} onClick={() => void tryClose()}>{t('skills.cancel')}</button>
          {own && <button className="cr-btn" disabled={!!saving} onClick={() => void save('copy')}>{saving === 'copy' ? t('skills.saving') : t('skills.saveAsNew')}</button>}
          <button className="cr-btn is-primary" disabled={!!saving} onClick={() => void save('save')}>{saving === 'save' ? t('skills.saving') : t('skills.save')}</button>
        </footer>
      </div>
    </div>
  )
}
