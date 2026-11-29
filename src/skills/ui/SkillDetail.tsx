import { useRef, useState } from 'react'

import { t } from '../../platform/i18n'
import { CATEGORIES, deleteSkill, field, PRIMARY, skillDesc, skillFiles, skillName, skillType, toggleSkillFavorite, useSkills, type Skill } from '../skills'
import { ask } from '../../ui/ask'
import { IconStar, IconStarFilled } from '../../generation/ui/icons'
import { IconChevron, IconClose, IconEye, IconMore } from '../../ui/icons'
import { Markdown } from '../../ui/Markdown'
import { Popover } from '../../ui/Popover'
import { applySkill, createInChat, skillSource } from './skillActions'
import { IconCode } from './SkillFilesField'
import { SkillTree } from './SkillTree'

const edit = (skill: Skill, copy = false) => useSkills.setState({ editing: { skill, copy } })

function Content({ skill }: { skill: Skill }) {
  const files = skillFiles(skill)
  const [path, setPath] = useState(PRIMARY)
  const [source, setSource] = useState(false)
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  const text = files.find((f) => f.path === path)?.content ?? ''
  return (
    <section className="cr-skill-section">
      <div className="cr-skill-section-head">
        <h4>{t('skills.contentTitle')}</h4>
        {files.length > 1 && (
          <>
            <span className="cr-skill-file-count">{t('skills.fileCount', files.length)}</span>
            <button ref={anchor} className={`cr-skill-file-pick${open ? ' is-open' : ''}`} onClick={() => setOpen(!open)}>
              <span>{path.split('/').pop()}</span><IconChevron size={14} />
            </button>
            <Popover anchor={anchor.current} open={open} onClose={() => setOpen(false)} className="cr-skill-file-menu">
              <SkillTree paths={files.map((f) => f.path)} selected={{ path, dir: false }} onSelect={(e) => { if (!e.dir) { setPath(e.path); setOpen(false) } }} />
            </Popover>
          </>
        )}
      </div>
      <div className="cr-skill-viewer">
        <div className="cr-skill-viewer-modes">
          <button title={t('skills.mode.preview')} className={source ? '' : 'is-active'} onClick={() => setSource(false)}><IconEye size={14} /></button>
          <button title={t('skills.source')} className={source ? 'is-active' : ''} onClick={() => setSource(true)}><IconCode size={14} /></button>
        </div>
        {source ? <pre>{text}</pre> : <Markdown text={text} />}
      </div>
    </section>
  )
}

function More({ skill }: { skill: Skill }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const remove = async () => {
    if (!await ask({ title: t('skills.deleteTitle'), message: t('skills.deleteConfirm', skillName(skill)), confirm: t('skills.delete'), danger: true })) return
    await deleteSkill(skill.id)
    useSkills.setState({ detail: null })
  }
  const item = (label: string, act: () => void, danger = false) => <button className={danger ? 'is-danger' : ''} onClick={() => { setOpen(false); act() }}>{label}</button>
  return (
    <>
      <button ref={ref} className="cr-skill-square" title={t('skills.more')} onClick={() => setOpen(!open)}><IconMore size={18} /></button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-skill-more">
        {skill.builtin
          ? item(t('skills.duplicate'), () => edit(skill, true))
          : <>
            {item(t('skills.editInChat'), () => createInChat(t('skills.intake.update'), skillSource(skill)))}
            {item(t('skills.editDetail'), () => edit(skill))}
            {item(t('skills.delete'), () => void remove(), true)}
          </>}
      </Popover>
    </>
  )
}

export function SkillDetail({ skill }: { skill: Skill }) {
  const close = () => useSkills.setState({ detail: null })
  const favorite = useSkills((s) => s.favorites.includes(skill.ref))
  const rows = (['description', 'use_scenario', 'how_to_use', 'output'] as const).map((k) => [k, k === 'description' ? skillDesc(skill) : field(skill, k)] as const).filter(([, v]) => v)
  return (
    <div className="cr-dialog-mask" onClick={close}>
      <div className="cr-skill-modal cr-skill-detail" onClick={(e) => e.stopPropagation()}>
        <button className="cr-skill-x cr-skill-detail-x" title={t('skills.close')} onClick={close}><IconClose size={16} /></button>
        <div className="cr-skill-detail-body">
          <div className="cr-skill-detail-head">
            <div className="cr-skill-detail-title">
              <b>{skillName(skill)}</b>
              <div className="cr-skill-meta">
                <span>{t(skill.builtin ? 'skills.builtinBadge' : 'skills.mineBadge')}</span>
                <i />
                {(CATEGORIES as readonly string[]).includes(skill.meta.category) && <><span>{t(`skills.category.${skill.meta.category}`)}</span><i /></>}
                <span>/{skill.id}</span>
                <i />
                <span>{t(`skills.type.${skillType(skill)}`)}</span>
              </div>
            </div>
            <span className="cr-gen-fill" />
            {skill.builtin && (
              <button
                className="cr-skill-square"
                title={t(favorite ? 'skills.favorited' : 'skills.favorite')}
                onClick={() => void toggleSkillFavorite(skill.ref)}
              >{favorite ? <IconStarFilled size={16} /> : <IconStar size={16} />}</button>
            )}
            <More skill={skill} />
            <button className="cr-skill-add" onClick={() => applySkill(skill.ref)}>{t('skills.add')}</button>
          </div>
          {rows.length > 0 && (
            <section className="cr-skill-section">
              <h4>{t('skills.intro')}</h4>
              {rows.map(([k, v]) => <div key={k} className="cr-skill-row-info"><span>{t(`skills.info.${k}`)}</span><p>{v}</p></div>)}
            </section>
          )}
          <Content skill={skill} />
        </div>
      </div>
    </div>
  )
}
