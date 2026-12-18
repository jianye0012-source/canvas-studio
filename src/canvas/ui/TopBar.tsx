import { useEffect, useRef, useState } from 'react'

import { shortId } from '../../platform/id'
import { t } from '../../platform/i18n'
import { CANVAS_NAME_MAX, cloneName, duplicateProject, listProjects, openProject, renameProject, trashProject, type ProjectEntry } from '../projects'
import { useReel } from '../store'
import { flush, useUnsaved } from '../sync'
import { openSettings } from '../../settings/open'
import { IconEdit } from '../../ui/assetIcons'
import { IconBoard, IconCheck, IconChevron, IconExpand, IconFlow, IconLogo, IconPlus, IconTrash } from '../../ui/icons'
import { ask } from '../../ui/ask'
import { Popover } from '../../ui/Popover'
import { useUi } from './uiState'
import '../../styles/canvas.css'

const confirmCanvasDelete = (name: string) => ask({ title: t('topbar.deleteCanvas'), message: t('home2.deleteCanvasConfirm', name), confirm: t('home.delete'), danger: true })

const SWITCH_MS = 280

function CanvasSwitcher() {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [list, setList] = useState<ProjectEntry[]>([])
  const [renaming, setRenaming] = useState<string | null>(null)
  const id = useReel((s) => s.id)
  const current = useReel((s) => s.name)
  const refresh = () => void listProjects().then((all) => setList(all.sort((a, b) => (b.created ?? b.updated) - (a.created ?? a.updated))))
  const label = (p: ProjectEntry) => (p.id === id ? current : p.name)
  const rename = (p: ProjectEntry, value: string) => {
    setRenaming(null)
    const name = value.trim()
    if (!name || name === label(p)) return
    if (p.id === id) useReel.getState().setName(name)
    else void renameProject(p.id, name).then(refresh)
  }
  useEffect(() => { if (open) refresh() }, [open])
  const going = useRef<ReturnType<typeof setTimeout>>(undefined)
  const remove = async (p: ProjectEntry) => {
    if (!await confirmCanvasDelete(label(p))) return
    await trashProject(p.id)
    if (p.id !== id) return refresh()
    const at = list.findIndex((x) => x.id === p.id)
    openProject((list[at + 1] ?? list[at - 1]).id)
  }
  return (
    <>
      <button ref={ref} className="cr-logo" title={t('topbar.canvases')} onClick={() => setOpen(!open)}><IconChevron /></button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} placement="bottom" className="cr-zoom-menu cr-canvas-menu">
        <button onClick={() => openProject(shortId() + shortId())}><span><IconPlus size={14} /> {t('topbar.newCanvas')}</span></button>
        <div className="cr-menu-sep" />
        {list.map((p) => (
          <div key={p.id} className={`cr-canvas-row${p.id === id ? ' is-active' : ''}`}>
            {renaming === p.id
              ? <input
                  className="cr-canvas-rename"
                  autoFocus
                  defaultValue={label(p)}
                  maxLength={CANVAS_NAME_MAX}
                  onFocus={(e) => e.currentTarget.select()}
                  onBlur={(e) => rename(p, e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setRenaming(null) }}
                />
              : (
                <button
                  onClick={(e) => { clearTimeout(going.current); if (p.id !== id && e.detail === 1) going.current = setTimeout(() => openProject(p.id), SWITCH_MS) }}
                  onDoubleClick={() => { clearTimeout(going.current); setRenaming(p.id) }}
                >
                  {p.id === id ? <IconCheck size={14} /> : <i />}<span>{label(p)}</span>
                </button>
              )}
            <span className="cr-canvas-acts">
              <button title={t('topbar.newWindow')} onClick={() => window.open(`?project=${p.id}`, '_blank')}><IconExpand size={13} /></button>
              <button title={t('topbar.renameCanvas')} onClick={() => setRenaming(p.id)}><IconEdit size={13} /></button>
              <button title={t('home.duplicate')} onClick={() => void duplicateProject(p.id, cloneName).then((copy) => (copy ? openProject(copy.id) : refresh()))}><IconPlus size={13} /></button>
              <button title={t(list.length > 1 ? 'home.delete' : 'home2.keepOne')} disabled={list.length < 2} onClick={() => void remove(p)}><IconTrash size={13} /></button>
            </span>
          </div>
        ))}
      </Popover>
    </>
  )
}

export function LogoMenu() {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const id = useReel((s) => s.id)
  const name = useReel((s) => s.name)
  const go = (view?: string) => {
    const url = new URL(location.href)
    url.searchParams.delete('project')
    if (view) url.searchParams.set('view', view)
    location.assign(url)
  }
  return (
    <>
      <button ref={ref} className="cr-logo" title={t('topbar.home')} onClick={() => setOpen(!open)}><IconLogo /></button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} placement="bottom" className="cr-zoom-menu">
        <button onClick={() => go()}>{t('topbar.home')}</button>
        <button onClick={() => go('projects')}>{t('home.nav.projects')}</button>
        <button onClick={() => openProject(shortId() + shortId())}>{t('topbar.newCanvas')}</button>
        <button onClick={() => { setOpen(false); useUi.setState({ panel: 'versions' }) }}>{t('toolbar.versions')}</button>
        <button onClick={() => { setOpen(false); openSettings('channels') }}>模型渠道与设置</button>
        <button onClick={() => { setOpen(false); useUi.setState({ settings: true }) }}>{t('settings.title')}</button>
        <div className="cr-menu-sep" />
        <button
          className="is-danger"
          onClick={() => {
            setOpen(false)
            void confirmCanvasDelete(name).then((ok) => { if (ok) return trashProject(id).then(() => go()) })
          }}
        >
          {t('topbar.deleteCanvas')}
        </button>
      </Popover>
    </>
  )
}

export function CanvasTitle() {
  const name = useReel((s) => s.name)
  const setName = useReel((s) => s.setName)
  const [draft, setDraft] = useState<string | null>(null)
  const value = draft ?? name
  const commit = () => {
    const next = draft?.trim()
    if (next && next !== name) setName(next)
    setDraft(null)
  }
  return (
    <>
      <input
        className="cr-project-name"
        value={value}
        aria-label={t('topbar.projectName')}
        size={Math.max(4, value.length + 1)}
        maxLength={CANVAS_NAME_MAX}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => { const el = e.currentTarget; setTimeout(() => el.select()) }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') { setDraft(null); setTimeout(() => (e.target as HTMLInputElement).blur()) }
        }}
      />
      <CanvasSwitcher />
    </>
  )
}

function Unsaved() {
  const unsaved = useUnsaved()
  if (!unsaved) return null
  return <button className="cr-unsaved" role="status" title={t('sync.saveFailed')} onClick={() => void flush()}>{t('sync.unsaved')}</button>
}

export function TopBar() {
  const name = useReel((s) => s.name)
  const view = useUi((s) => s.view)
  const setView = useUi((s) => s.setView)
  const docked = useUi((s) => s.panel === 'assets')
  useEffect(() => { document.title = `${name} - 画布工作台` }, [name])
  return (
    <div className={`cr-topbar-wrap${docked ? ' is-docked' : ''}`}>
      {!docked && (
        <div className="cr-topbar">
          <LogoMenu />
          <CanvasTitle />
          <Unsaved />
        </div>
      )}
      <div className="cr-topbar cr-view-switch">
        <button className={view === 'canvas' ? 'is-active' : ''} title={t('topbar.workflow')} onClick={() => setView('canvas')}><IconFlow /></button>
        <button className={view === 'storyboard' ? 'is-active' : ''} title={t('topbar.storyboard')} onClick={() => setView('storyboard')}><IconBoard /></button>
      </div>
    </div>
  )
}
