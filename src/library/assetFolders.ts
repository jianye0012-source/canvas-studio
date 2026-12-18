import { create } from 'zustand'

import { call, send } from '../platform/gateway/api'
import { readPref, writePref } from '../platform/gateway/userStore'
import { addSubject, loadSubjects, updateSubjects, useLibrary, type Subject, type SubjectKind } from './library'

interface Folder { id: string; name: string; parent?: string }

interface Row { id: string; name: string; root: string | null; parent: string | null }

interface Store { folders: Folder[]; tags: string[] }

export const KIND_FOLDERS: SubjectKind[] = ['character', 'scene', 'prop', 'effect', 'other', 'none']

export const useFolders = create<Store>(() => ({ folders: [], tags: [] }))

const isKind = (id: string | undefined): id is SubjectKind => KIND_FOLDERS.includes(id as SubjectKind)

const folderOf = (row: Row): Folder => ({ id: row.id, name: row.name, parent: row.parent ?? row.root ?? undefined })

const placeOf = (parent: string | undefined) => (isKind(parent) ? { root: parent, parent: null } : { root: null, parent: parent ?? null })

const listFolders = async () => ((await call<{ folders: Row[] }>('/comfyreel/folders?scope=subjects'))?.folders ?? []).map(folderOf)

export async function loadFolders() {
  const [folders, tags] = await Promise.all([listFolders(), readPref<string[]>('asset-tags', [])])
  useFolders.setState({ folders, tags })
}

async function patch(id: string, body: object) {
  const row = await call<Row>(`/comfyreel/folders/${encodeURIComponent(id)}`, send('PATCH', body))
  if (row) useFolders.setState({ folders: useFolders.getState().folders.map((f) => (f.id === id ? folderOf(row) : f)) })
}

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
  const row = await call<Row>('/comfyreel/folders', send('POST', { scope: 'subjects', name, ...placeOf(parent) }))
  if (!row) throw new Error(`no folder ${parent}`)
  useFolders.setState({ folders: [...useFolders.getState().folders, folderOf(row)] })
  return row.id
}

export const renameFolder = (id: string, name: string) => patch(id, { name })

export const moveFolder = (id: string, parent: string | undefined) => patch(id, placeOf(parent))

export async function addTag(name: string) {
  const { tags } = useFolders.getState()
  if (tags.includes(name)) return
  useFolders.setState({ tags: [...tags, name] })
  await writePref('asset-tags', [...tags, name])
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
  await call(`/comfyreel/folders/${encodeURIComponent(id)}`, { method: 'DELETE' })
  useFolders.setState({ folders: await listFolders() })
  await loadSubjects()
}
