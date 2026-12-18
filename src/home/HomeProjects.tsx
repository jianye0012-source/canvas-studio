import { useEffect, useRef, useState } from 'react'

import { t } from '../platform/i18n'
import { listTrash, purgeProject, restoreProject, TRASH_DAYS, type ProjectEntry } from '../canvas/projects'
import { ask } from '../ui/ask'
import { useEscape } from '../ui/escape'
import { newProject } from './HomeFeatures'
import { IconBack, IconClose, IconPlus, IconSearch, IconTrash } from '../ui/icons'
import { Cover, day, ProjectCard } from './ProjectCard'
import { toast } from '../ui/Toast'
import '../styles/home.css'

const PAGE = 20
const SEARCH_MS = 300
const DAY_MS = 86400000

function TrashDialog({ onClose, onRestored }: { onClose: () => void; onRestored: () => void }) {
  const [items, setItems] = useState<ProjectEntry[] | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const refresh = () => void listTrash().then((list) => { setItems(list); setPicked([]) })
  useEffect(refresh, [])
  useEscape(onClose)
  const restore = async () => {
    for (const id of picked) await restoreProject(id)
    toast(t('home2.restored', picked.length))
    refresh()
    onRestored()
  }
  const purge = async () => {
    const names = (items ?? []).filter((p) => picked.includes(p.id)).map((p) => p.name)
    if (!await ask({ title: t('home.purge'), message: t('home.purgeConfirm', names.length, names.slice(0, 3).join(t('home.listSep'))), confirm: t('home.purge'), danger: true })) return
    for (const id of picked) await purgeProject(id)
    toast(t('home.purged', names.length))
    refresh()
  }
  const left = (p: ProjectEntry) => Math.min(TRASH_DAYS, Math.max(0, Math.ceil((p.trashed! + TRASH_DAYS * DAY_MS - Date.now()) / DAY_MS)))
  const all = !!items?.length && picked.length === items.length
  return (
    <div className="cr-dialog-mask" onClick={onClose}>
      <div className="cr-trash" onClick={(e) => e.stopPropagation()}>
        <header className="cr-trash-head">
          <div><b>{t('home.nav.trash')}</b><small>{t('home.trashHint', TRASH_DAYS)}</small></div>
          <button className="cr-chars-icon" onClick={onClose}><IconClose size={16} /></button>
        </header>
        <div className="cr-trash-body">
          {items?.length === 0 && <div className="cr-trash-empty">{t('home.trashEmpty')}</div>}
          {items?.map((p) => (
            <label key={p.id} className={`cr-trash-row${picked.includes(p.id) ? ' is-picked' : ''}`}>
              <input
                type="checkbox"
                className="cr-home-check"
                checked={picked.includes(p.id)}
                onChange={() => setPicked(picked.includes(p.id) ? picked.filter((x) => x !== p.id) : [...picked, p.id])}
              />
              <span className="cr-trash-cover"><Cover src={p.cover} /></span>
              <b>{p.name}</b>
              <small>{day(p.trashed!)} · {t('home.daysLeft', left(p))}</small>
            </label>
          ))}
        </div>
        <footer className="cr-trash-foot">
          <label>
            <input type="checkbox" className="cr-home-check" disabled={!items?.length} checked={all} onChange={() => setPicked(all ? [] : (items ?? []).map((p) => p.id))} />
            {t('home2.selectAll')}
          </label>
          <span>{t('home.picked', picked.length)}</span>
          <span className="cr-gen-fill" />
          <button className="cr-hist-act is-danger" disabled={!picked.length} onClick={() => void purge()}>{t('home.purge')}</button>
          <button className="cr-hist-act is-primary" disabled={!picked.length} onClick={() => void restore()}>{t('home.restore')}</button>
        </footer>
      </div>
    </div>
  )
}

interface Props { projects: ProjectEntry[] | null; onBack: () => void; onChanged: () => void }

export function ProjectsView({ projects, onBack, onChanged }: Props) {
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const [trash, setTrash] = useState(false)
  const [count, setCount] = useState(PAGE)
  const end = useRef<HTMLDivElement>(null)
  const [composing, setComposing] = useState(false)
  useEffect(() => {
    if (composing) return
    const timer = setTimeout(() => { setQuery(input.trim().toLowerCase()); setCount(PAGE) }, SEARCH_MS)
    return () => clearTimeout(timer)
  }, [input, composing])
  const matched = (projects ?? []).filter((p) => !query || p.name.toLowerCase().includes(query)).sort((a, b) => (b.created ?? b.updated) - (a.created ?? a.updated))
  const shown = matched.slice(0, count)
  useEffect(() => {
    const el = end.current
    if (!el) return
    const watch = new IntersectionObserver(([e]) => { if (e.isIntersecting) setCount((c) => c + PAGE) })
    watch.observe(el)
    return () => watch.disconnect()
  }, [projects, query, count])
  return (
    <>
      <div className="cr-proj-head">
        <button className="cr-proj-back" onClick={onBack}><IconBack size={14} />{t('home.back')}</button>
        <i />
        <b>{t('home.allProjects')}</b>
        <span className="cr-gen-fill" />
        <label className="cr-proj-search">
          <IconSearch size={14} />
          <input
            placeholder={t('home.search')}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={(e) => { setInput(e.currentTarget.value); setComposing(false) }}
          />
          {input && <button title={t('home2.clear')} onClick={() => setInput('')}><IconClose size={12} /></button>}
        </label>
        <button className="cr-proj-btn" onClick={() => setTrash(true)}><IconTrash size={14} />{t('home.nav.trash')}</button>
      </div>
      <div className="cr-proj-grid">
        {!query && (
          <button className="cr-proj-card cr-proj-new" onClick={() => newProject()}>
            <span className="cr-proj-cover"><IconPlus size={20} /><b>{t('home.startCreating')}</b></span>
            <span className="cr-home-meta"><span>{t('home.newProjectHint')}</span></span>
          </button>
        )}
        {shown.map((p) => <ProjectCard key={p.id} p={p} vertical onChanged={onChanged} />)}
        {!projects && Array.from({ length: 4 }, (_, i) => <div key={i} className="cr-proj-card cr-skeleton"><div className="cr-proj-cover" /><div className="cr-home-meta"><b /><span /></div></div>)}
      </div>
      {projects && <div ref={end} className="cr-proj-end">{matched.length ? (shown.length === matched.length ? t('home.noMore') : '') : t(query ? 'home2.noMatch' : 'home2.noProjects')}</div>}
      {trash && <TrashDialog onClose={() => setTrash(false)} onRestored={onChanged} />}
    </>
  )
}
