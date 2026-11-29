import { lazy, Suspense, useRef, useState } from 'react'

import { t } from '../../platform/i18n'
import { LIMITS, MAX_BYTES, MAX_FILES, parseSkill, PRIMARY, type SkillFile } from '../skills'
import { ask } from '../../ui/ask'
import { IconChevron, IconExpand, IconEye, IconUpload, stroke } from '../../ui/icons'
import { diffStat, SkillDiff } from './SkillDiff'
import { SkillOptimize } from './SkillOptimize'
import { baseOf, parentOf, SkillTree, type Entry, type Stat } from './SkillTree'
import { toast } from '../../ui/Toast'

const SkillMdEditor = lazy(() => import('./SkillMdEditor'))

const MD = /\.(md|markdown)$/i

export const IconCode = ({ size = 16 }: { size?: number }) => stroke(size, <path d="M7 6l-4 4 4 4M13 6l4 4-4 4" />)
const IconDiff = ({ size = 16 }: { size?: number }) => stroke(size, <><path d="M5 3.5h7l3 3v10H5z" /><path d="M8 8.5h4M10 6.5v4M8 13h4" /></>)
const IconCollapse =({ size = 14 }: { size?: number }) => stroke(size, <path d="M16.5 3.5L12 8M12 4v4h4M3.5 16.5L8 12M8 16v-4H4" />)

type Mode = 'preview' | 'code' | 'diff'

interface Props {
  label: string
  files: SkillFile[]
  onChange: (files: SkillFile[]) => void
  onMeta: (meta: Record<string, string>) => void
  context: string
  online?: Record<string, string>
  defaultMode?: Mode
  error?: string
}

const taken = (files: SkillFile[], dirs: string[], path: string) => files.some((f) => f.path === path || f.path.startsWith(`${path}/`)) || dirs.some((d) => d === path || d.startsWith(`${path}/`))
const under = (path: string, entry: Entry) => path === entry.path || (entry.dir && path.startsWith(`${entry.path}/`))
const moved = (path: string, from: string, to: string) => (path === from ? to : path.startsWith(`${from}/`) ? to + path.slice(from.length) : path)

function changes(online: Record<string, string>, files: SkillFile[], deleted: Set<string>) {
  const stats = new Map<string, Stat>()
  for (const [path, content] of [...files.map((f) => [f.path, f.content]), ...[...deleted].map((p) => [p, ''])]) {
    const stat = diffStat(online[path] ?? '', content)
    if (stat) stats.set(path, stat)
  }
  return stats
}

function stripMeta(file: SkillFile, onMeta: (meta: Record<string, string>) => void): SkillFile {
  if (file.path !== PRIMARY || !file.content.startsWith('---')) return file
  const { meta, body } = parseSkill(file.content)
  onMeta(meta)
  return { ...file, content: body }
}

export function SkillFilesField({ label, files, onChange, onMeta, context, online, defaultMode = 'preview', error }: Props) {
  const [selected, setSelected] = useState<Entry | null>({ path: PRIMARY, dir: false })
  const [dirs, setDirs] = useState<string[]>([])
  const [mode, setMode] = useState<Mode>(defaultMode)
  const [focused, setFocused] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [rev, setRev] = useState(0)
  const [upload, setUpload] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const folderInput = useRef<HTMLInputElement>(null)
  const current = selected && !selected.dir ? files.find((f) => f.path === selected.path) : undefined
  const remount = () => setRev((r) => r + 1)
  const setContent = (content: string) => current && onChange(files.map((f) => (f.path === current.path ? { ...f, content } : f)))

  const checkName = (name: string, dir: boolean) => {
    const n = name.trim()
    if (!n) {
      toast(t('skills.nameEmpty'), true)
      return
    }
    if (/[\\/]/.test(n)) {
      toast(t('skills.nameInvalid'), true)
      return
    }
    return dir || MD.test(n) ? n : `${n}.md`
  }
  const refuse = (message: string) => {
    toast(message, true)
    return false
  }
  const create = (parent: string, name: string, dir: boolean) => {
    const n = checkName(name, dir)
    if (!n) return false
    const path = parent ? `${parent}/${n}` : n
    if (taken(files, dirs, path)) return refuse(t('skills.nameConflict'))
    if (!dir && files.length >= MAX_FILES) return refuse(t('skills.maxFiles', MAX_FILES))
    if (dir) setDirs([...dirs, path])
    else { onChange([...files, { path, content: '' }]); setSelected({ path, dir: false }); remount() }
    return true
  }
  const relocate = (entry: Entry, to: string, conflict: string) => {
    if (entry.path === PRIMARY) return refuse(t('skills.primaryLocked'))
    if (to === entry.path) return true
    if ((entry.dir && to.startsWith(`${entry.path}/`)) || taken(files, dirs, to)) return refuse(conflict)
    onChange(files.map((f) => ({ ...f, path: entry.dir ? moved(f.path, entry.path, to) : f.path === entry.path ? to : f.path })))
    setDirs(dirs.map((d) => (entry.dir ? moved(d, entry.path, to) : d)))
    if (selected) setSelected({ ...selected, path: entry.dir ? moved(selected.path, entry.path, to) : selected.path === entry.path ? to : selected.path })
    return true
  }
  const rename = (entry: Entry, name: string) => {
    const n = checkName(name, entry.dir)
    if (!n) return false
    const parent = parentOf(entry.path)
    return relocate(entry, parent ? `${parent}/${n}` : n, t('skills.nameConflict'))
  }
  const move = (entry: Entry, to: string) => relocate(entry, to ? `${to}/${baseOf(entry.path)}` : baseOf(entry.path), t('skills.moveConflict'))
  const remove = async (entry: Entry) => {
    if (entry.path === PRIMARY) return
    const name = baseOf(entry.path)
    if (!await ask({ title: t(entry.dir ? 'skills.deleteFolderTitle' : 'skills.deleteFileTitle'), message: t('skills.deleteEntry', name), confirm: t('skills.delete'), danger: true })) return
    onChange(files.filter((f) => !under(f.path, entry)))
    setDirs(dirs.filter((d) => !under(d, entry)))
    if (selected && under(selected.path, entry)) { setSelected({ path: PRIMARY, dir: false }); remount() }
  }

  const merge = async (incoming: SkillFile[]) => {
    const next = new Map(files.map((f) => [f.path, f.content]))
    for (const f of incoming) next.set(f.path, f.content)
    if (next.size > MAX_FILES) return toast(t('skills.maxFiles', MAX_FILES), true)
    if (new Blob([...next.values()]).size > MAX_BYTES) return toast(t('skills.maxSize', MAX_BYTES / 1048576), true)
    const clash = incoming.filter((f) => files.find((x) => x.path === f.path)?.content.trim()).map((f) => baseOf(f.path)).join(t('skills.listSep'))
    if (clash && !await ask({ title: t('skills.replaceTitle', clash), message: t('skills.replaceMessage', clash), confirm: t('skills.replace') })) return
    onChange([...next].map(([path, content]) => ({ path, content })))
    setSelected({ path: incoming.find((f) => f.path === PRIMARY)?.path ?? incoming[0].path, dir: false })
    remount()
  }
  const pickFile = async (file: File | undefined) => {
    if (!file) return
    const primary = files.find((f) => f.path === PRIMARY)
    const path = !primary?.content.trim() ? PRIMARY : file.name
    await merge([stripMeta({ path, content: await file.text() }, onMeta)])
  }
  const pickFolder = async (list: File[]) => {
    const rel = (f: File) => { const p = f.webkitRelativePath || f.name; return p.includes('/') ? p.slice(p.indexOf('/') + 1) : p }
    const md = list.filter((f) => MD.test(f.name) && !rel(f).split('/').some((s) => s.startsWith('.')))
    if (!md.length) return toast(t('skills.folderNoMd'), true)
    if (md.length > MAX_FILES) return toast(t('skills.maxFiles', MAX_FILES), true)
    if (md.reduce((n, f) => n + f.size, 0) > MAX_BYTES) return toast(t('skills.maxSize', MAX_BYTES / 1048576), true)
    const read = await Promise.all(md.map(async (f) => ({ path: rel(f), content: await f.text() }))).catch(() => null)
    if (!read) return toast(t('skills.readFolderFailed'), true)
    await merge(read.map((f) => stripMeta(f, onMeta)))
  }

  const over = !!current && current.content.length > LIMITS.content
  const diffing = mode === 'diff' && !!online
  const deleted = diffing ? new Set(Object.keys(online).filter((p) => !files.some((f) => f.path === p))) : undefined
  const stats = diffing ? changes(online, files, deleted!) : undefined
  const switchMode = (m: Mode) => {
    if (m !== 'diff' && selected && deleted?.has(selected.path)) setSelected({ path: PRIMARY, dir: false })
    setMode(m)
    remount()
  }
  const icons = { preview: IconEye, code: IconCode, diff: IconDiff }
  const tools = (
    <>
      <div className="cr-skill-modes">
        {(online ? ['preview', 'code', 'diff'] as const : ['preview', 'code'] as const).map((m) => {
          const Icon = icons[m]
          return <button key={m} className={mode === m ? 'is-active' : ''} onClick={() => switchMode(m)}><Icon size={14} />{t(`skills.mode.${m}`)}</button>
        })}
      </div>
      <span className="cr-skill-tool-sep" />
      <div className="cr-skill-upload" onMouseEnter={() => setUpload(true)} onMouseLeave={() => setUpload(false)}>
        <button className="cr-skill-tool"><IconUpload size={12} />{t('skills.upload')}<IconChevron /></button>
        {upload && (
          <div className="cr-skill-upload-menu">
            <button onClick={() => { setUpload(false); fileInput.current?.click() }}>{t('skills.uploadFile')}</button>
            <button onClick={() => { setUpload(false); folderInput.current?.click() }}>{t('skills.uploadFolder')}</button>
          </div>
        )}
      </div>
      <SkillOptimize content={current?.content ?? ''} context={context} disabled={!current} onApply={(text) => { setContent(text); remount() }} />
    </>
  )
  const pane = (
    <div className={`cr-skill-pane${error ? ' is-error' : ''}`} onFocus={() => setFocused(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false) }}>
      <SkillTree
        paths={files.map((f) => f.path)}
        dirs={dirs}
        selected={selected}
        onSelect={(e) => { setSelected(e); remount() }}
        stats={stats}
        deleted={deleted}
        edit={{ onCreate: create, onRename: rename, onDelete: (e) => void remove(e), onMove: move }}
      />
      {diffing && selected && !selected.dir && (current || deleted?.has(selected.path)) ? (
        <div className="cr-skill-editor"><SkillDiff original={online[selected.path] ?? ''} modified={current?.content ?? ''} /></div>
      ) : current ? (
        <div className="cr-skill-editor">
          {mode === 'code'
            ? (
              <textarea
                key={`${current.path}:${rev}`}
                defaultValue={current.content}
                placeholder={t(current.path === PRIMARY ? 'skills.contentPlaceholder' : 'skills.filePlaceholder')}
                onChange={(e) => setContent(e.target.value)}
              />
            )
            : (
              <Suspense fallback={<div className="cr-skill-hint">…</div>}>
                <SkillMdEditor
                  key={`${current.path}:${rev}`}
                  value={current.content}
                  placeholder={t(current.path === PRIMARY ? 'skills.contentPlaceholder' : 'skills.filePlaceholder')}
                  onChange={setContent}
                />
              </Suspense>
            )}
          {(focused || over) && <span className={`cr-skill-count${over ? ' is-over' : ''}`}>{current.content.length}/{LIMITS.content}</span>}
        </div>
      ) : <div className="cr-skill-hint">{t('skills.selectFile')}</div>}
    </div>
  )
  return (
    <div className="cr-skill-field">
      <div className="cr-skill-field-head">
        <span>{label}<em> *</em></span>
        <span className="cr-gen-fill" />
        {tools}
        <button className="cr-skill-tool is-icon" title={t('skills.expand')} onClick={() => setExpanded(true)}><IconExpand size={14} /></button>
      </div>
      <input ref={fileInput} type="file" accept=".md,.markdown,text/markdown" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void pickFile(f) }} />
      <input
        ref={(el) => { folderInput.current = el; el?.setAttribute('webkitdirectory', '') }}
        type="file"
        multiple
        hidden
        onChange={(e) => { const list = [...(e.target.files ?? [])]; e.target.value = ''; if (list.length) void pickFolder(list) }}
      />
      {!expanded && pane}
      {error && <span className="cr-skill-error">{error}</span>}
      {expanded && (
        <div className="cr-dialog-mask" onClick={() => setExpanded(false)}>
          <div className="cr-skill-expanded" onClick={(e) => e.stopPropagation()}>
            <header>
              <b>{label}</b>
              <span className="cr-gen-fill" />
              {tools}
              <button className="cr-skill-tool is-icon" title={t('skills.collapse')} onClick={() => { setExpanded(false); remount() }}><IconCollapse /></button>
            </header>
            {pane}
          </div>
        </div>
      )}
    </div>
  )
}
