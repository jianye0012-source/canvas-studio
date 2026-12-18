import { create } from 'zustand'

import { listItems, readPref, syncItems, writePref } from '../platform/gateway/userStore'
import { shortId } from '../platform/id'
import { addSubject, updateSubjects, useLibrary, type Subject, type SubjectKind } from './library'

interface Folder { id: string; name: string; parent?: string }

interface Store { folders: Folder[]; tags: string[] }

export const KIND_FOLDERS: SubjectKind[] = ['character', 'scene', 'prop', 'effect', 'other', 'none']

export const useFolders = create<Store>(() => ({ folders: [], tags: [] }))

export async function loadFolders() {
  const [folders, tags] = await Promise.all([listItems<Folder>('asset-folders'), readPref<string[]>('asset-tags', [])])
  useFolders.setState({ folders, tags })
}

async function save(next: Partial<Store>) {
  const before = useFolders.getState().folders
  useFolders.setState(next)
  if (next.folders) await syncItems('asset-folders', before, next.folders)
  if (next.tags) await writePref('asset-tags', next.tags)
}

const isKind = (id: string | undefined): id is SubjectKind => KIND_FOLDERS.includes(id as SubjectKind)

export const locationOf = (s: Subject) => (s.folder && useFolders.getState().folders.some((f) => f.id === s.folder) ? s.folder : s.kind)

export const depthOf = (id: string): number => {
  if (isKind(id)) return 1
  const f = useFolders.getState().folders.find((x) => x.id === id)
  return f?.parent ? 1 + depthOf(f.parent) : 1
}

export const within = (id: string, ancestor: string): boolean => {
  if (id === ancestor) return true
  const parent = useFolders.getState().folders.find((x) => x.id === id)?.parent
  return !!parent && within(parent, ancestor)
}

export const countIn = (id: string, subjects: Subject[]): number => subjects.filter((s) => locationOf(s) === id).length
  + useFolders.getState().folders.filter((f) => f.parent === id).reduce((sum, f) => sum + countIn(f.id, subjects), 0)

export async function addFolder(name: string, parent?: string) {
  const id = shortId()
  await save({ folders: [...useFolders.getState().folders, { id, name, parent }] })
  return id
}

export const renameFolder = (id: string, name: string) => save({ folders: useFolders.getState().folders.map((f) => (f.id === id ? { ...f, name } : f)) })

export const moveFolder = (id: string, parent: string | undefined) => save({ folders: useFolders.getState().folders.map((f) => (f.id === id ? { ...f, parent } : f)) })

export async function addTag(name: string) {
  const { tags } = useFolders.getState()
  if (!tags.includes(name)) await save({ tags: [...tags, name] })
}

const placeIn = <T extends Pick<Subject, 'kind' | 'folder'>>(s: T, target: string): T => (isKind(target) ? { ...s, kind: target, folder: undefined } : { ...s, folder: target })

export const addSubjectIn = (part: Omit<Subject, 'id' | 'created'>, target: string) => addSubject(placeIn(part, target))

export const moveSubjects = (ids: string[], target: string) => updateSubjects(ids, (s) => placeIn(s, target))

export const tagSubjects = (ids: string[], tag: string, on: boolean) => updateSubjects(ids, (s) => ({
  ...s,
  tags: on ? [...new Set([...(s.tags ?? []), tag])] : (s.tags ?? []).filter((x) => x !== tag),
}))

export async function organize(ids: string[], uncategorized: string) {
  const picked = useLibrary.getState().subjects.filter((s) => ids.includes(s.id))
  const bucket = (s: Subject) => s.tags?.[0] ?? uncategorized
  for (const name of new Set(picked.map(bucket))) {
    const target = useFolders.getState().folders.find((f) => !f.parent && f.name === name)?.id ?? await addFolder(name)
    await moveSubjects(picked.filter((s) => bucket(s) === name).map((s) => s.id), target)
  }
}

export async function removeFolder(id: string) {
  const { folders } = useFolders.getState()
  const parent = folders.find((f) => f.id === id)?.parent
  const inside = useLibrary.getState().subjects.filter((s) => s.folder === id).map((s) => s.id)
  await updateSubjects(inside, (s) => (parent ? placeIn(s, parent) : { ...s, folder: undefined }))
  await save({ folders: folders.filter((f) => f.id !== id).map((f) => (f.parent === id ? { ...f, parent } : f)) })
}
