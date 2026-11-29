import { useReactFlow } from '@xyflow/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { addFolder, KIND_FOLDERS, loadFolders, locationOf, renameFolder, useFolders } from '../assetFolders'
import { t } from '../../platform/i18n'
import { dragSubject } from '../../canvas/refDrag'
import { loadSubjects, updateSubject, useLibrary, type Subject } from '../library'
import { IconFolder } from '../../ui/assetIcons'
import { AssetMenu, type MenuTarget } from './AssetMenu'
import { BatchBar } from './BatchBar'
import { SubjectDialog } from './SubjectDialog'
import { TagFilter } from './TagFilter'
import { IconFilter } from '../../generation/ui/icons'
import { IconCheck, IconChevron, IconClose, IconMore, IconPlus, IconSearch } from '../../ui/icons'
import { insertSubject, SaveSubject } from './LibraryPanels'
import { Popover } from '../../ui/Popover'
import '../../styles/library.css'

const IconBatch = () => (
  <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="3" y="3.5" width="4.5" height="4.5" rx="1" /><path d="M4.2 14.5l1 1 2-2.2M10.5 5.75H17M10.5 14.25H17" />
  </svg>
)

export function AssetLibrary() {
  const subjects = useLibrary((s) => s.subjects)
  const folders = useFolders((s) => s.folders)
  const rf = useReactFlow()
  const [open, setOpen] = useState<string[]>([])
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const [tags, setTags] = useState<string[]>([])
  const [adding, setAdding] = useState(false)
  const [pop, setPop] = useState<'create' | 'filter' | null>(null)
  const [menu, setMenu] = useState<{ target: MenuTarget; anchor: HTMLElement } | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [batch, setBatch] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [editing, setEditing] = useState<Subject | null | undefined>(undefined)
  const createRef = useRef<HTMLButtonElement>(null)
  const filterRef = useRef<HTMLButtonElement>(null)
  useEffect(() => { void loadSubjects(); void loadFolders() }, [])

  const q = query.trim().toLowerCase()
  const filtering = !!q || tags.length > 0
  const shown = subjects.filter((s) => (!q || s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q)) && (!tags.length || tags.some((x) => s.tags?.includes(x))))
  const itemsIn = (id: string) => shown.filter((s) => locationOf(s) === id)
  const foldersIn = (id: string | undefined) => folders.filter((f) => f.parent === id)
  const has = (id: string): boolean => itemsIn(id).length > 0 || foldersIn(id).some((f) => has(f.id))
  const toggle = (id: string) => setOpen(open.includes(id) ? open.filter((x) => x !== id) : [...open, id])
  const pick = (id: string) => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id])
  const expand = (id: string) => setOpen((o) => (o.includes(id) ? o : [...o, id]))

  const newFolder = async () => {
    setPop(null)
    setRenaming(await addFolder(t('lib.newFolder')))
  }
  const rename = (value: string, apply: (name: string) => unknown) => {
    setRenaming(null)
    if (value.trim()) void apply(value.trim())
  }
  const nameField = (id: string, name: string, apply: (name: string) => unknown) => (renaming === id
    ? (
      <input
        className="cr-tree-rename"
        autoFocus
        defaultValue={name}
        maxLength={40}
        onClick={(e) => e.stopPropagation()}
        onFocus={(e) => e.target.select()}
        onBlur={(e) => rename(e.target.value, apply)}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.stopPropagation(); setRenaming(null) } }}
      />
    )
    : <span className="cr-tree-name">{name}</span>)
  const check = (id: string) => batch && (
    <button className="cr-lib-pick" onClick={() => pick(id)}>
      <i className={`cr-lib-check${picked.includes(id) ? ' is-on' : ''}`}>{picked.includes(id) && <IconCheck size={12} />}</i>
    </button>
  )
  const more = (target: MenuTarget) => !batch && (
    <span className="cr-tree-acts">
      <button title={t('assets.more')} onClick={(e) => setMenu({ target, anchor: e.currentTarget })}><IconMore size={14} /></button>
    </span>
  )

  const item = (s: Subject, depth: number) => (
    <div
      key={s.id}
      className="cr-tree-row"
      style={{ paddingLeft: depth * 22 + 24 }}
      title={batch ? s.description : t('p2.dragHint')}
      draggable={!batch}
      onDragStart={(e) => dragSubject(e, s.id, s.name)}
    >
      <button className="cr-tree-main" onClick={() => (batch ? pick(s.id) : insertSubject(s, rf.screenToFlowPosition({ x: innerWidth / 2, y: innerHeight / 2 })))}>
        <img className="cr-tree-thumb" src={s.image} loading="lazy" />
        {nameField(s.id, s.name, (name) => updateSubject(s.id, (x) => ({ ...x, name })))}
        {!!s.tags?.length && <small className="cr-lib-tag">{s.tags[0]}{s.tags.length > 1 ? ` +${s.tags.length - 1}` : ''}</small>}
      </button>
      {more({ subject: s })}
      {check(s.id)}
    </div>
  )

  const folder = (id: string, name: string, depth: number, builtin: boolean): ReactNode => {
    if (filtering && !has(id)) return null
    const expanded = open.includes(id) || filtering
    const count = subjects.filter((s) => locationOf(s) === id).length
    return (
      <div key={id}>
        <div className="cr-tree-row" style={{ paddingLeft: depth * 22 }}>
          <button className="cr-tree-twist" aria-expanded={expanded} onClick={() => toggle(id)}><span className={expanded ? '' : 'is-closed'}><IconChevron /></span></button>
          <button className="cr-tree-main" onClick={() => toggle(id)}>
            <span className="cr-tree-folder"><IconFolder size={22} /></span>
            {builtin ? <span className="cr-tree-name">{name}</span> : nameField(id, name, (next) => renameFolder(id, next))}
            <small>{count}</small>
          </button>
          {more({ folder: id, name })}
          {!builtin && check(id)}
        </div>
        {expanded && (
          <>
            {foldersIn(id).map((f) => folder(f.id, f.name, depth + 1, false))}
            {itemsIn(id).map((s) => item(s, depth + 1))}
            {!filtering && !foldersIn(id).length && !itemsIn(id).length && <div className="cr-lib-empty" style={{ paddingLeft: depth * 22 + 60 }}>{t('lib.emptyFolder')}</div>}
          </>
        )}
      </div>
    )
  }

  const pickedItems = subjects.filter((s) => picked.includes(s.id))
  const pickedFolders = folders.filter((f) => picked.includes(f.id)).map((f) => f.id)
  return (
    <>
      <div className="cr-drawer-bar">
        {searching ? (
          <label className="cr-drawer-search">
            <IconSearch />
            <input
              autoFocus
              placeholder={t('assets.searchAssets')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setSearching(false); setQuery('') } }}
            />
            <button onClick={() => { setSearching(false); setQuery('') }}><IconClose size={14} /></button>
          </label>
        ) : (
          <button className="cr-drawer-icon" title={t('assets.searchAssets')} onClick={() => setSearching(true)}><IconSearch /></button>
        )}
        <button className={`cr-drawer-icon${batch ? ' is-active' : ''}`} title={t('lib.batch')} onClick={() => { setBatch(!batch); setPicked([]) }}><IconBatch /></button>
        <button ref={filterRef} className={`cr-drawer-icon${tags.length ? ' is-active' : ''}`} title={t('lib.filter')} onClick={() => setPop('filter')}><IconFilter /></button>
        <span className="cr-gen-fill" />
        <button ref={createRef} className={`cr-drawer-icon${adding ? ' is-active' : ''}`} title={t('lib.create')} onClick={() => setPop('create')}><IconPlus size={16} /></button>
      </div>
      <Popover anchor={createRef.current} open={pop === 'create'} onClose={() => setPop(null)} placement="bottom" className="cr-zoom-menu cr-lib-menu">
        <button onClick={() => { setPop(null); setEditing(null) }}>{t('subj.createTitle')}</button>
        <button onClick={() => void newFolder()}>{t('lib.newFolder')}</button>
        <button onClick={() => { setPop(null); setAdding(!adding) }}>{t('library.save')}</button>
      </Popover>
      {pop === 'filter' && <TagFilter anchor={filterRef.current} value={tags} onApply={setTags} onClose={() => setPop(null)} />}
      {adding && <SaveSubject onDone={() => setAdding(false)} />}
      <div className="cr-tree">
        {KIND_FOLDERS.map((k) => folder(k, t(`library.kind.${k}`), 0, true))}
        {foldersIn(undefined).map((f) => folder(f.id, f.name, 0, false))}
        {filtering && !shown.length && <div className="cr-side-empty">{t('assets.noMatch')}</div>}
      </div>
      {batch && (
        <BatchBar
          items={pickedItems}
          folders={pickedFolders}
          total={subjects.length + folders.length}
          onAll={() => setPicked([...subjects.map((s) => s.id), ...folders.map((f) => f.id)])}
          onClear={() => setPicked([])}
          onExit={() => { setBatch(false); setPicked([]) }}
        />
      )}
      {menu && (
        <AssetMenu
          target={menu.target}
          anchor={menu.anchor}
          onClose={() => setMenu(null)}
          onRename={() => setRenaming('subject' in menu.target ? menu.target.subject.id : menu.target.folder)}
          onEdit={setEditing}
          onSubfolder={(id) => { if ('folder' in menu.target) expand(menu.target.folder); setRenaming(id) }}
        />
      )}
      {editing !== undefined && <SubjectDialog subject={editing ?? undefined} onClose={() => setEditing(undefined)} />}
    </>
  )
}
