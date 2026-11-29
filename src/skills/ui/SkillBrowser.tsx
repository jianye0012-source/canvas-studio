import { useEffect, useState } from 'react'

import { t } from '../../platform/i18n'
import { CATEGORIES, findSkill, loadSkills, skillDesc, skillName, skillType, TYPES, useSkills, type Skill } from '../skills'
import { IconFilter } from '../../generation/ui/icons'
import { IconAudio, IconChevron, IconClose, IconImage, IconPlus, IconSearch, IconText, IconVideo } from '../../ui/icons'
import { applySkill } from './skillActions'
import { SkillDetail } from './SkillDetail'
import { SkillEditor } from './SkillEditor'
import { SkillTile, TABS, useSkillList, type SkillTab } from './SkillPicker'
import '../../styles/skills.css'

const TYPE_ICONS = { image: IconImage, video: IconVideo, audio: IconAudio, text: IconText }

function SkillCover({ skill }: { skill: Skill }) {
  const type = skillType(skill)
  const Icon = TYPE_ICONS[type]
  return (
    <div className={`cr-skill-cover is-${type}`}>
      <Icon size={44} />
      <SkillTile skill={skill} size={16} />
      <em>{t(`skills.type.${type}`)}</em>
    </div>
  )
}

const create = () => useSkills.setState({ editing: { skill: null } })

function Library() {
  const [tab, setTab] = useState<SkillTab>('general')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [type, setType] = useState('')
  const list = useSkillList(tab, query).filter((s) => (tab !== 'general' || !category || s.meta.category === category) && (!type || skillType(s) === type))
  const close = () => useSkills.setState({ library: false })
  return (
    <div className="cr-dialog-mask" onClick={close}>
      <div className="cr-skill-browser" onClick={(e) => e.stopPropagation()}>
        <header>
          {TABS.map((k) => <button key={k} className={`cr-skill-browser-tab${tab === k ? ' is-active' : ''}`} onClick={() => setTab(k)}>{t(`skills.libraryTab.${k}`)}</button>)}
          <span className="cr-gen-fill" />
          <button title={t('skills.close')} onClick={close}><IconClose size={16} /></button>
        </header>
        <div className="cr-skill-browser-body">
          <div className="cr-skill-bar">
            {tab === 'general' && (
              <div className="cr-skill-cats">
                {['', ...CATEGORIES].map((c) => <button key={c} className={category === c ? 'is-active' : ''} onClick={() => setCategory(c)}>{t(`skills.category.${c || 'recommended'}`)}</button>)}
              </div>
            )}
            <span className="cr-gen-fill" />
            {tab === 'mine' && <button className="cr-btn" onClick={create}><IconPlus size={14} />{t('skills.create')}</button>}
            <label className={`cr-skill-type-filter${type ? ' is-active' : ''}`} title={t('skills.typeFilter')}>
              <IconFilter size={14} />
              <select value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">{t('skills.type.all')}</option>
                {TYPES.map((k) => <option key={k} value={k}>{t(`skills.type.${k}`)}</option>)}
              </select>
              <IconChevron size={12} />
            </label>
            <label className="cr-skill-search"><IconSearch size={14} /><input value={query} placeholder={t('skills.search')} onChange={(e) => setQuery(e.target.value)} /></label>
          </div>
          {list.length === 0 && <div className="cr-side-empty">{query || type || category ? t('skills.none') : t('skills.noMine')}</div>}
          <div className="cr-skill-grid">
            {list.map((s) => (
              <div key={s.ref} className="cr-skill-card" onClick={() => useSkills.setState({ detail: s.ref })}>
                <SkillCover skill={s} />
                <div className="cr-skill-card-text">
                  <b>{skillName(s)}</b>
                  <p>{skillDesc(s)}</p>
                  <small>{t(s.builtin ? 'skills.builtinBadge' : 'skills.mineBadge')}<i />/{s.id}</small>
                </div>
                <button className="cr-skill-use" aria-label={t('skills.useAria', skillName(s))} onClick={(e) => { e.stopPropagation(); applySkill(s.ref) }}>{t('skills.use')}</button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export function SkillBrowser() {
  const { library, detail, editing } = useSkills()
  const shown = detail ? findSkill(detail) : null
  useEffect(() => {
    if (!library && !detail && !editing) return
    void loadSkills()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || useSkills.getState().editing) return
      useSkills.setState(useSkills.getState().detail ? { detail: null } : { library: false })
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [library, !!detail, !!editing])
  return (
    <>
      {library && <Library />}
      {shown && <SkillDetail skill={shown} />}
      {editing && <SkillEditor target={editing} />}
    </>
  )
}
