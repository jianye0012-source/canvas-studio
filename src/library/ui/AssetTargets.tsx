import { useState, type ReactNode } from 'react'

import { addTag, depthOf, KIND_FOLDERS, tagSubjects, useFolders, within } from '../assetFolders'
import { t } from '../../platform/i18n'
import { useLibrary, type SubjectKind } from '../library'
import { IconFolder } from '../../ui/assetIcons'
import { IconCheck, IconPlus } from '../../ui/icons'

export const folderName = (id: string) => (KIND_FOLDERS.includes(id as SubjectKind) ? t(`library.kind.${id}`) : useFolders.getState().folders.find((f) => f.id === id)?.name ?? id)

export function FolderTargets({ moving = [], onPick }: { moving?: string[]; onPick: (id: string | undefined) => void }) {
  const folders = useFolders((s) => s.folders)
  const ok = (id: string) => moving.every((m) => depthOf(id) === 1 && !within(id, m) && !folders.some((f) => f.parent === m))
  const row = (id: string, name: string, depth: number) => (
    <button key={id} disabled={!ok(id)} style={{ paddingLeft: 10 + depth * 16 }} onClick={() => onPick(id)}><span><IconFolder size={16} />{name}</span></button>
  )
  const branch = (parent: string, depth: number): ReactNode[] => folders.filter((f) => f.parent === parent).flatMap((f) => [row(f.id, f.name, depth), ...branch(f.id, depth + 1)])
  return (
    <>
      {moving.length > 0 && <button onClick={() => onPick(undefined)}><span><IconFolder size={16} />{t('lib.root')}</span></button>}
      {KIND_FOLDERS.flatMap((k) => [row(k, t(`library.kind.${k}`), 0), ...branch(k, 1)])}
      {folders.filter((f) => !f.parent).flatMap((f) => [row(f.id, f.name, 0), ...branch(f.id, 1)])}
    </>
  )
}

export function TagList({ ids }: { ids: string[] }) {
  const tags = useFolders((s) => s.tags)
  const subjects = useLibrary((s) => s.subjects).filter((s) => ids.includes(s.id))
  const [adding, setAdding] = useState(false)
  const has = (tag: string) => subjects.length > 0 && subjects.every((s) => s.tags?.includes(tag))
  const create = async (name: string) => {
    setAdding(false)
    if (!name.trim()) return
    await addTag(name.trim())
    await tagSubjects(ids, name.trim(), true)
  }
  return (
    <>
      <div className="cr-lib-menu-head">{t('lib.tags')}<button title={t('lib.newTag')} onClick={() => setAdding(true)}><IconPlus size={14} /></button></div>
      {adding && (
        <input
          className="cr-lib-menu-input"
          autoFocus
          placeholder={t('lib.tagName')}
          onBlur={(e) => void create(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.stopPropagation(); setAdding(false) } }}
        />
      )}
      {!tags.length && !adding && <div className="cr-lib-menu-empty">{t('lib.noTags')}</div>}
      {tags.map((tag) => <button key={tag} onClick={() => void tagSubjects(ids, tag, !has(tag))}>{tag}{has(tag) && <IconCheck />}</button>)}
    </>
  )
}
