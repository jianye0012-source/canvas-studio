import { useEffect, useRef, useState, type ReactNode } from 'react'

import { t } from '../../platform/i18n'
import { BUILTIN, findSkill, isHidden, loadSkills, skillDesc, skillName, useSkills, type Skill } from '../skills'
import { IconGrid, IconProduct } from '../../generation/ui/icons'
import { useBot } from '../../agent/bot'
import { IconAudio, IconChat, IconChevron, IconChevronRight, IconClose, IconFilm, IconMic, IconPerson, IconPlus, IconSearch, IconUpload, stroke } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import '../../styles/skills.css'

export const IconSkill = ({ size = 16 }: { size?: number }) => stroke(size, <><rect x="3" y="3" width="14" height="14" rx="3.5" /><path d="M11.5 6.5l-3 7" /></>)

const ICONS: Record<string, (p: { size?: number }) => ReactNode> = {
  'explainer-video': IconMic,
  'beat-sync-montage': IconAudio,
  'batch-ad-variants': IconGrid,
  'short-drama': IconFilm,
  'character-sheet': IconPerson,
  'product-showcase': IconProduct,
}

export function SkillTile({ skill, size = 18 }: { skill: Skill; size?: number }) {
  const Icon = (skill.builtin && ICONS[skill.id]) || IconSkill
  return <span className={`cr-skill-tile${skill.builtin ? '' : ' is-mine'}`}><Icon size={size} /></span>
}

export const TABS = ['general', 'favorites', 'mine'] as const
export type SkillTab = (typeof TABS)[number]

function matches(s: Skill, query: string) {
  const q = query.toLowerCase()
  return [skillName(s), s.id, skillDesc(s)].some((v) => v.toLowerCase().includes(q))
}

export function useSkillList(tab: SkillTab, query: string) {
  const { mine, favorites } = useSkills()
  const all = [...BUILTIN, ...mine]
  const pool = tab === 'general' ? all : tab === 'mine' ? mine : favorites.map((ref) => all.find((s) => s.ref === ref)).filter((s) => !!s)
  const q = query.toLowerCase()
  const direct = (s: Skill) => (skillName(s).toLowerCase().includes(q) || s.id.includes(q) ? 0 : 1)
  return pool.filter((s) => !isHidden(s) && matches(s, query)).sort((a, b) => direct(a) - direct(b))
}

interface PanelProps { query: string; onPick: (ref: string) => void; onClose: () => void; tab: SkillTab; onTab: (tab: SkillTab) => void }

function SkillPanel({ query, onPick, onClose, search, tab, onTab, active }: PanelProps & { search: boolean; active?: number }) {
  const [own, setOwn] = useState('')
  const list = useSkillList(tab, search ? own : query)
  useEffect(() => { void loadSkills() }, [])
  const [menu, setMenu] = useState(false)
  const browse = (view: 'list' | 'chat' | 'import') => {
    onClose()
    useSkills.setState(view === 'list' ? { library: true } : view === 'chat' ? { intake: true } : { editing: { skill: null } })
    if (view === 'chat') useBot.setState({ open: true })
  }
  const entry = (view: 'chat' | 'import', Icon: typeof IconPlus) => (
    <button onMouseDown={(e) => e.preventDefault()} onClick={() => browse(view)}>
      <Icon size={16} /><span><b>{t(`skills.new.${view}`)}</b><small>{t(`skills.new.${view}Desc`)}</small></span>
    </button>
  )
  return (
    <>
      <header className="cr-skill-head">
        <b>{t('skills.title')}</b>
        <span className="cr-gen-fill" />
        <div className="cr-skill-create">
          <button className={menu ? 'is-open' : ''} onMouseDown={(e) => e.preventDefault()} onClick={() => setMenu(!menu)}><IconPlus size={14} />{t('skills.create')}<IconChevron size={12} /></button>
          {menu && <div className="cr-skill-create-menu">{entry('chat', IconChat)}{entry('import', IconUpload)}</div>}
        </div>
        <button onMouseDown={(e) => e.preventDefault()} onClick={() => browse('list')}>{t('skills.all')}</button>
      </header>
      <div className="cr-skill-bar">
        <div className="cr-skill-tabs">
          {TABS.map((k) => <button key={k} className={tab === k ? 'is-active' : ''} onMouseDown={(e) => e.preventDefault()} onClick={() => onTab(k)}>{t(`skills.tab.${k}`)}</button>)}
        </div>
        {search && <label className="cr-skill-search"><IconSearch size={14} /><input autoFocus value={own} placeholder={t('skills.search')} onChange={(e) => setOwn(e.target.value)} /></label>}
      </div>
      <div className="cr-skill-list">
        {list.length === 0 && <div className="cr-side-empty">{query || own ? t('skills.none') : t('skills.noMine')}</div>}
        {list.map((s, i) => (
          <button key={s.ref} className={`cr-skill-row${i === active ? ' is-active' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(s.ref)}>
            <SkillTile skill={s} />
            <span className="cr-skill-text"><b>{skillName(s)}<i>/{s.id}</i></b><small>{skillDesc(s)}</small></span>
          </button>
        ))}
      </div>
      {tab === 'general' && (
        <footer className="cr-skill-foot">
          <button onMouseDown={(e) => e.preventDefault()} onClick={() => browse('list')}>{t('skills.viewAll')}<IconChevronRight size={14} /></button>
        </footer>
      )}
    </>
  )
}

export function SkillButton() {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<SkillTab>('general')
  const picked = useSkills((s) => s.picked)
  return (
    <>
      <button ref={ref} className={`cr-gen-icon${open || picked ? ' is-open' : ''}`} title={t('skills.title')} onClick={() => setOpen(!open)}><IconSkill /></button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-skill-pop">
        <SkillPanel search query="" tab={tab} onTab={setTab} onClose={() => setOpen(false)} onPick={(r) => { useSkills.setState({ picked: r }); setOpen(false) }} />
      </Popover>
    </>
  )
}

export function SlashPanel({ anchor, query, active, ...rest }: Omit<PanelProps, 'query'> & { anchor: HTMLElement | null; query: string | null; active: number }) {
  return (
    <Popover anchor={anchor} open={query !== null} onClose={rest.onClose} className="cr-skill-pop">
      <SkillPanel search={false} query={query ?? ''} active={active} {...rest} />
    </Popover>
  )
}

export function SkillTag({ id, name }: { id: string; name: string }) {
  useSkills((s) => s.mine)
  const skill = findSkill(id)
  return <span className="cr-skill-tag" title={skill ? skillDesc(skill) : name}><IconSkill size={12} />{skill ? skillName(skill) : name}</span>
}

export function SkillChip() {
  const picked = useSkills((s) => s.picked)
  useSkills((s) => s.mine)
  const skill = picked ? findSkill(picked) : null
  if (!skill) return null
  return (
    <span className="cr-chip cr-skill-chip" title={skillDesc(skill)}>
      <IconSkill size={14} /><span className="cr-chip-name">{skillName(skill)}</span>
      <span className="cr-chip-x" onClick={() => useSkills.setState({ picked: null })}><IconClose size={10} /></span>
    </span>
  )
}
