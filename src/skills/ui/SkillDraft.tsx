import { useEffect, useState } from 'react'

import { t } from '../../platform/i18n'
import { splitDrafts } from '../skillDraft'
import { findSkill, loadSkills, metaForm, PRIMARY, saveSkillFolder, skillDesc, skillName, useSkills, type Draft } from '../skills'
import { IconPencil } from '../../ui/icons'
import { Markdown, type Plain } from '../../ui/Markdown'
import { applySkill } from './skillActions'
import { validate } from './SkillEditor'
import { IconSkill } from './SkillPicker'
import { toast } from '../../ui/Toast'
import '../../styles/skills.css'

const body = (draft: Draft) => draft.files.find((f) => f.path === PRIMARY)?.content.trim() ?? ''

function useSavedRef(draft: Draft) {
  const { saved, mine } = useSkills()
  return saved[draft.key] ?? mine.find((s) => s.meta.name === draft.meta.name && s.body.trim() === body(draft))?.ref
}

function Paper() {
  return (
    <span className="cr-skill-paper" aria-hidden>
      <span><IconSkill size={11} />{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} />)}</span>
    </span>
  )
}

function SavedCard({ skillRef, updated }: { skillRef: string; updated: boolean }) {
  const skill = findSkill(skillRef)
  if (!skill) return null
  return (
    <div className="cr-skill-card-wrap">
      <div className="cr-skill-card-label"><IconSkill size={14} /><span>{t(updated ? 'skills.savedCard' : 'skills.createdCard')}</span></div>
      <div className="cr-skill-chatcard">
        <div className="cr-skill-chatcard-main">
          <Paper />
          <div><b title={skillName(skill)}>{skillName(skill)}</b>{skillDesc(skill) && <small>{skillDesc(skill)}</small>}</div>
        </div>
        <div className="cr-skill-chatcard-actions">
          <button onClick={() => useSkills.setState({ detail: skillRef })}>{t('skills.viewDetail')}</button>
          <button className="is-primary" onClick={() => applySkill(skillRef)}>{t('skills.use')}</button>
        </div>
      </div>
    </div>
  )
}

function DraftCard({ draft }: { draft: Draft }) {
  const savedRef = useSavedRef(draft)
  const [saving, setSaving] = useState(false)
  useEffect(() => { void loadSkills() }, [])
  const target = useSkills((s) => s.mine.find((m) => m.id === draft.meta.updates))
  const form = metaForm(draft.meta)
  const edit = () => useSkills.setState({ editing: { skill: null, draft } })
  const save = async () => {
    if (saving || savedRef) return
    if (Object.values(validate(form, draft.files)).some(Boolean)) return edit()
    setSaving(true)
    try {
      const ref = await saveSkillFolder(target?.id ?? null, form, draft.files)
      useSkills.setState((s) => ({ saved: { ...s.saved, [draft.key]: ref } }))
      toast(t(target ? 'skills.updated' : 'skills.created'))
    } catch (e) {
      toast(e instanceof Error ? e.message : t('skills.operationFailed'), true)
    } finally {
      setSaving(false)
    }
  }
  return (
    <>
      <div className="cr-skill-card-wrap">
        <div className="cr-skill-card-label"><IconSkill size={14} /><span>{t(target ? 'skills.draftUpdated' : 'skills.draftCreated')}</span></div>
        <div className="cr-skill-chatcard">
          <div className="cr-skill-chatcard-main">
            <Paper />
            <div>
              <b title={form.name}>{form.name || t('skills.untitled')}<em>{t('skills.draftBadge')}</em></b>
              {form.description && <small title={form.description}>{form.description}</small>}
            </div>
          </div>
          <div className="cr-skill-chatcard-actions">
            <button className="is-icon" title={t('skills.draftEdit')} aria-label={t('skills.draftEdit')} onClick={edit}><IconPencil size={14} /></button>
            <button disabled={saving || !!savedRef} onClick={() => void save()}>
              {saving && <span className="cr-spinner cr-spinner-xs" />}{t(saving ? 'skills.saving' : savedRef ? 'skills.saved' : 'skills.save')}
            </button>
            <button disabled={!savedRef} title={savedRef ? undefined : t('skills.addAfterSave')} onClick={() => savedRef && applySkill(savedRef)}>{t('skills.addToChat')}</button>
          </div>
        </div>
      </div>
      {savedRef && <SavedCard skillRef={savedRef} updated={!!target} />}
    </>
  )
}

export function SkillText({ text, rich }: { text: string; rich?: Plain }) {
  if (!text.includes('~~~skill')) return <Markdown text={text} rich={rich} />
  return (
    <>
      {splitDrafts(text).map((s, i) => (
        s.kind === 'text' ? <Markdown key={i} text={s.text} rich={rich} />
          : s.kind === 'draft' ? <DraftCard key={i} draft={s.draft} />
            : <div key={i} className="cr-thinking"><span className="cr-spinner cr-spinner-sm" />{t('skills.drafting')}</div>
      ))}
    </>
  )
}
