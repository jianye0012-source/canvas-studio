import { useEffect, useState, type DragEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../../platform/i18n'
import { PRIMARY } from '../skills'
import { IconChevron, IconChevronRight, IconPlus } from '../../ui/icons'

export interface Entry { path: string; dir: boolean }
export interface Stat { added: number; removed: number }

interface TreeEdit {
  onCreate: (parent: string, name: string, dir: boolean) => boolean
  onRename: (entry: Entry, name: string) => boolean
  onDelete: (entry: Entry) => void
  onMove: (entry: Entry, to: string) => boolean
}

interface Props {
  paths: string[]
  dirs?: string[]
  selected: Entry | null
  onSelect: (e: Entry) => void
  stats?: Map<string, Stat>
  deleted?: Set<string>
  edit?: TreeEdit
}

interface Node { name: string; path: string; dir: boolean; children: Node[] }

export const parentOf = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '')
export const baseOf = (path: string) => path.split('/').pop() ?? path

function build(paths: string[], dirs: string[]): Node[] {
  const root: Node = { name: '', path: '', dir: true, children: [] }
  const add = (path: string, dir: boolean) => {
    let at = root
    path.split('/').forEach((name, i, all) => {
      const sub = all.slice(0, i + 1).join('/')
      const last = i === all.length - 1
      let next = at.children.find((c) => c.name === name && c.dir === (!last || dir))
      if (!next) at.children.push(next = { name, path: sub, dir: !last || dir, children: [] })
      at = next
    })
  }
  dirs.forEach((d) => add(d, true))
  paths.forEach((p) => add(p, false))
  const sort = (list: Node[]): Node[] => list
    .sort((a, b) => (a.path === PRIMARY ? -1 : b.path === PRIMARY ? 1 : Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name)))
    .map((n) => ({ ...n, children: sort(n.children) }))
  return sort(root.children)
}

const IconFile = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" aria-hidden>
    <path d="M5 2.5h6.5L15.5 6.5v11h-10.5zM11.5 2.5v4h4" />
  </svg>
)
const IconFolder = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" aria-hidden>
    <path d="M2.5 5.5a1 1 0 011-1h4l1.5 2h7.5a1 1 0 011 1v8a1 1 0 01-1 1h-13a1 1 0 01-1-1z" />
  </svg>
)
const IconNewFolder = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M2.5 5.5a1 1 0 011-1h4l1.5 2h7.5a1 1 0 011 1v8a1 1 0 01-1 1h-13a1 1 0 01-1-1zM10 9.5v4M8 11.5h4" />
  </svg>
)

function NameInput({ initial, depth, dir, onDone }: { initial: string; depth: number; dir: boolean; onDone: (name: string | null) => void }) {
  const [value, setValue] = useState(initial)
  return (
    <div className="cr-skill-tree-row is-editing" style={{ paddingLeft: 8 + depth * 14 }}>
      {dir ? <IconFolder /> : <IconFile />}
      <input
        autoFocus
        value={value}
        onFocus={(e) => e.currentTarget.setSelectionRange(0, initial.replace(/\.md$/, '').length)}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => onDone(value)}
        onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') onDone(null) }}
      />
    </div>
  )
}

type Editing = { kind: 'create'; parent: string; dir: boolean } | { kind: 'rename'; entry: Entry }

export function SkillTree({ paths, dirs = [], selected, onSelect, stats, deleted, edit }: Props) {
  const [closed, setClosed] = useState<Set<string>>(new Set())
  const [editing, setEditing] = useState<Editing | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; entry: Entry } | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const tree = build([...paths, ...(deleted ? [...deleted] : [])], dirs)
  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(null)
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [menu])
  const target = selected ? (selected.dir ? selected.path : parentOf(selected.path)) : ''
  const create = (dir: boolean) => {
    if (target) setClosed((c) => { const n = new Set(c); n.delete(target); return n })
    setEditing({ kind: 'create', parent: target, dir })
  }
  const finish = (name: string | null) => {
    const e = editing
    if (!e || !edit) return
    if (name === null || (e.kind === 'create' ? edit.onCreate(e.parent, name, e.dir) : edit.onRename(e.entry, name))) setEditing(null)
  }
  const drop = (to: string) => (ev: DragEvent) => {
    ev.preventDefault()
    ev.stopPropagation()
    setOver(null)
    const raw = ev.dataTransfer.getData('text/x-skill-entry')
    if (raw && edit) edit.onMove(JSON.parse(raw), to)
  }
  const dropProps = (to: string) => edit ? {
    onDragOver: (ev: DragEvent) => { if (ev.dataTransfer.types.includes('text/x-skill-entry')) { ev.preventDefault(); ev.stopPropagation(); setOver(to) } },
    onDrop: drop(to),
  } : {}
  const rows = (list: Node[], depth: number): ReactNode[] => list.flatMap((n) => {
    const entry = { path: n.path, dir: n.dir }
    if (editing?.kind === 'rename' && editing.entry.path === n.path) return [<NameInput key={n.path} initial={n.name} depth={depth} dir={n.dir} onDone={finish} />]
    const open = n.dir && !closed.has(n.path)
    const stat = stats?.get(n.path)
    const gone = deleted?.has(n.path)
    const row = (
      <div
        key={n.path}
        className={`cr-skill-tree-row${selected?.path === n.path ? ' is-active' : ''}${gone ? ' is-deleted' : ''}${over === n.path ? ' is-over' : ''}`}
        style={{ paddingLeft: 8 + depth * 14 }}
        draggable={!!edit && n.path !== PRIMARY && !gone}
        onDragStart={(ev) => ev.dataTransfer.setData('text/x-skill-entry', JSON.stringify(entry))}
        {...(n.dir ? dropProps(n.path) : {})}
        onClick={() => {
          if (n.dir) setClosed((c) => { const s = new Set(c); if (s.has(n.path)) s.delete(n.path); else s.add(n.path); return s })
          onSelect(entry)
        }}
        onContextMenu={(ev) => { if (!edit || gone) return; ev.preventDefault(); setMenu({ x: ev.clientX, y: ev.clientY, entry }) }}
      >
        {n.dir ? (open ? <IconChevron /> : <IconChevronRight />) : <IconFile />}
        {n.dir && <IconFolder />}
        <span className="cr-skill-tree-name" title={n.path === PRIMARY ? t('skills.primaryFile') : n.path}>{n.name}</span>
        {stat && <span className="cr-skill-tree-stat"><b>+{stat.added}</b><i>−{stat.removed}</i></span>}
      </div>
    )
    const inside = open ? rows(n.children, depth + 1) : []
    const draft = editing?.kind === 'create' && editing.parent === n.path && open
      ? [<NameInput key={`${n.path}/+`} initial={editing.dir ? '' : '.md'} depth={depth + 1} dir={editing.dir} onDone={finish} />]
      : []
    return [row, ...draft, ...inside]
  })
  return (
    <div className={`cr-skill-tree${over === '' ? ' is-over' : ''}`} {...dropProps('')} onDragLeave={() => setOver(null)}>
      {edit && (
        <header>
          <span>{t('skills.tree')}</span>
          <button title={t('skills.newFile')} onClick={() => create(false)}><IconPlus size={14} /></button>
          <button title={t('skills.newFolder')} onClick={() => create(true)}><IconNewFolder /></button>
        </header>
      )}
      {editing?.kind === 'create' && editing.parent === '' && <NameInput initial={editing.dir ? '' : '.md'} depth={0} dir={editing.dir} onDone={finish} />}
      {rows(tree, 0)}
      {menu && createPortal(
        <div className="cr-skill-tree-menu" style={{ left: menu.x, top: menu.y }} onPointerDown={(e) => e.stopPropagation()}>
          {(['rename', 'delete'] as const).map((k) => (
            <button
              key={k}
              disabled={menu.entry.path === PRIMARY}
              title={menu.entry.path === PRIMARY ? t('skills.primaryLocked') : undefined}
              onClick={() => { setMenu(null); if (k === 'rename') setEditing({ kind: 'rename', entry: menu.entry }); else edit?.onDelete(menu.entry) }}
            >{t(`skills.${k}`)}</button>
          ))}
        </div>,
        document.body,
      )}
    </div>
  )
}
