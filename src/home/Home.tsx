import { useEffect, useState } from 'react'

import { t } from '../platform/i18n'
import { loadSubjects, removeSubject, useLibrary, type Subject, type SubjectKind } from '../library/library'
import { listProjects, type ProjectEntry } from '../canvas/projects'
import { confirmDelete } from '../ui/ask'
import { SubjectDialog } from '../library/ui/SubjectDialog'
import { loadCast, useCast } from '../library/builtinCast'
import { KuanyanImport } from '../library/ui/KuanyanImport'
import { Features, ModelTiles, newProject } from './HomeFeatures'
import { ProjectsView } from './HomeProjects'
import { openSettings } from '../settings/open'
import { SetupBanner } from '../settings/SetupBanner'
import '../styles/settings.css'
import { IconAudio, IconBack, IconChevronRight, IconClose, IconImage, IconLogo, IconPerson, IconPlus, IconScissors, IconScript, IconSpark, IconText, IconVideo } from '../ui/icons'
import { ProjectCard } from './ProjectCard'
import { Toast } from '../ui/Toast'
import { LanguageNav } from '../ui/LanguageMenu'
import { AgentSettingsNav } from '../ui/AgentSettingsLink'
import '../styles/canvas.css'

type View = 'home' | 'projects' | 'library'

const QUICK: [string, typeof IconImage][] = [['video', IconVideo], ['image', IconImage], ['audio', IconAudio], ['script', IconScript], ['edit', IconScissors]]

const RECENT = 4

function Library() {
  const subjects = useLibrary((s) => s.subjects)
  const [filter, setFilter] = useState<SubjectKind | 'all'>('all')
  const [editing, setEditing] = useState<Subject | null | undefined>(undefined)
  const cast = useCast((s) => s.cast)
  useEffect(() => { void loadSubjects(); void loadCast() }, [])
  const list = subjects.filter((s) => filter === 'all' || s.kind === filter)
  const builtins = cast.filter((s) => filter === 'all' || s.kind === filter)
  return (
    <>
      <h2>{t('side.library')}<button className="cr-home-create" onClick={() => setEditing(null)}><IconPlus size={14} />{t('subj.createTitle')}</button></h2>
      <div className="cr-side-tabs cr-home-tabs">
        {(['all', 'character', 'scene', 'prop'] as const).map((k) => <button key={k} className={k === filter ? 'is-active' : ''} onClick={() => setFilter(k)}>{t(`library.kind.${k}`)}</button>)}
      </div>
      {list.length + builtins.length === 0 && <div className="cr-home-none">{t('home.libraryEmpty')}</div>}
      <div className="cr-home-subjects">
        {list.map((s) => (
          <div key={s.id} className="cr-lib-card" title={s.description}>
            <button title={t('subj.edit')} onClick={() => setEditing(s)}><img src={s.image} loading="lazy" /></button>
            <span>{s.name} · {t(`library.one.${s.kind}`)}</span>
            <button className="cr-lib-del" title={t('home.delete')} onClick={() => void confirmDelete(s.name).then((ok) => { if (ok) return removeSubject(s.id) })}><IconClose size={12} /></button>
          </div>
        ))}
        {builtins.map((s) => (
          <div key={s.id} className="cr-lib-card is-builtin" title={`${s.description}
${t('cast.readOnly')}`}>
            <button tabIndex={-1} aria-disabled="true"><img src={s.sheets?.avatar ?? s.image} loading="lazy" /></button>
            <span>{s.name} · {t(`library.one.${s.kind}`)}</span>
            <em className="cr-lib-builtin">{t('voice.builtinTag')}</em>
          </div>
        ))}
      </div>
      {editing !== undefined && <SubjectDialog subject={editing ?? undefined} onClose={() => setEditing(undefined)} />}
    </>
  )
}

export function Home() {
  const [view, setViewState] = useState<View>(() => (new URL(location.href).searchParams.get('view') as View) ?? 'home')
  const setView = (v: View) => {
    const url = new URL(location.href)
    if (v === 'home') url.searchParams.delete('view')
    else url.searchParams.set('view', v)
    history.replaceState(null, '', url)
    setViewState(v)
  }
  const [projects, setProjects] = useState<ProjectEntry[] | null>(null)
  const [kuanyan, setKuanyan] = useState(false)
  useEffect(() => { void listProjects().then(setProjects) }, [])
  const refresh = () => void listProjects().then(setProjects)
  const nav: [View, string, typeof IconImage][] = [
    ['home', t('home.nav.home'), IconLogo],
    ['projects', t('home.nav.projects'), IconText],
    ['library', t('home.nav.library'), IconPerson],
  ]
  return (
    <div className="cr-home-shell">
      <aside className="cr-home-side">
        <div className="cr-home-brand"><IconLogo size={24} /><span>画布工作台</span></div>
        {nav.map(([v, label, Icon]) => (
          <button key={v} className={`cr-home-nav${view === v ? ' is-active' : ''}`} onClick={() => setView(v)}><Icon size={18} />{label}</button>
        ))}
        <div className="cr-home-section">{t('home.nav.create')}</div>
        <button className="cr-home-nav" onClick={() => newProject()}><IconPlus size={18} />{t('home.newCanvas')}</button>
        <AgentSettingsNav />
        <LanguageNav />
        <button className="cr-home-nav" onClick={() => setKuanyan(true)}><IconSpark size={18} />{t('kuanyan.nav')}</button>
        <div className="cr-home-section">设置</div>
        <button className="cr-home-nav" onClick={() => openSettings('channels')}><IconSpark size={18} />模型渠道</button>
        <button className="cr-home-nav" onClick={() => openSettings('skills')}><IconScript size={18} />Skill 与 MCP</button>
        <button className="cr-home-nav" onClick={() => openSettings('general')}><IconBack size={18} />通用设置</button>
      </aside>
      <main className="cr-home">
        {view === 'home' && (
          <>
            <SetupBanner />
            <button className="cr-home-new" onClick={() => newProject()}>
              <span className="cr-home-new-btn"><IconPlus size={28} /></span>
              <span>{t('home.newCanvas')}</span>
            </button>
            <div className="cr-home-quick">
              <ModelTiles />
              {QUICK.map(([kind, Icon]) => (
                <button key={kind} onClick={() => newProject(kind)}><span><Icon size={26} /></span>{t(`quick.${kind}`)}</button>
              ))}
            </div>
            {projects?.length !== 0 && (
              <>
                <div className="cr-home-head-row">
                  <h2>{t('home.recent')}</h2>
                  <button className="cr-home-all" onClick={() => setView('projects')}>{t('home.viewAll')}<IconChevronRight /></button>
                </div>
                <div className="cr-home-list">
                  {projects?.slice(0, RECENT).map((p) => <ProjectCard key={p.id} p={p} onChanged={refresh} />)
                    ?? Array.from({ length: RECENT }, (_, i) => (
                      <div key={i} className="cr-home-card cr-skeleton">
                        <div className="cr-home-cover" />
                        <div className="cr-home-meta"><b /><span /></div>
                      </div>
                    ))}
                </div>
              </>
            )}
            <Features />
          </>
        )}
        {view === 'projects' && <ProjectsView projects={projects} onBack={() => setView('home')} onChanged={refresh} />}
        {view === 'library' && <Library />}
        <Toast />
        {kuanyan && <KuanyanImport onClose={() => setKuanyan(false)} />}
      </main>
    </div>
  )
}
