import { create } from 'zustand'

import { call, send } from '../platform/gateway/api'
import { t } from '../platform/i18n'
import { readPref, writePref } from '../platform/gateway/userStore'
import { ASSET_TYPES, loadAssets, type AssetType } from './assets'

export interface AssetFolder { id: string; name: string; parent?: string; cover?: string; created: number }

interface Row { id: string; name: string; parent: string | null; cover?: string | null; created?: number }

const TAGS = 'media-asset-tags'

const MAX_DEPTH = 3

export const TAG_MAX = 10

const DEFAULT_FOLDERS: AssetType[] = ['character', 'scene', 'prop', 'style', 'audio']

export const useAssetLibrary = create<{ folders: AssetFolder[]; tags: string[] }>(() => ({ folders: [], tags: [] }))

const folderOf = (row: Row): AssetFolder => ({ id: row.id, name: row.name, parent: row.parent ?? undefined, cover: row.cover ?? undefined, created: row.created ?? 0 })

const listFolders = async () => ((await call<{ folders: Row[] }>('/comfyreel/folders?scope=assets'))?.folders ?? []).map(folderOf)

export async function loadAssetLibrary() {
  const [folders, tags] = await Promise.all([listFolders(), readPref<string[]>(TAGS, [])])
  useAssetLibrary.setState({ folders, tags })
}

const folderOfId = (id: string | undefined) => useAssetLibrary.getState().folders.find((x) => x.id === id)

const folderDepth = (id: string | undefined): number => {
  const f = folderOfId(id)
  return f ? 1 + folderDepth(f.parent) : 0
}

export const canNest = (parent: string | undefined) => folderDepth(parent) < MAX_DEPTH

export const folderPath = (id: string | undefined): AssetFolder[] => {
  const f = folderOfId(id)
  return f ? [...folderPath(f.parent), f] : []
}

export const within = (id: string | undefined, ancestor: string): boolean => !!id && (id === ancestor || within(folderOfId(id)?.parent, ancestor))

export const subtreeDepth = (id: string): number => 1 + Math.max(0, ...useAssetLibrary.getState().folders.filter((f) => f.parent === id).map((f) => subtreeDepth(f.id)))

export const canMoveFolder = (id: string, target: string | undefined) => !within(target, id) && folderDepth(target) + subtreeDepth(id) <= MAX_DEPTH

export const subtreeOf = (id: string): string[] => [id, ...useAssetLibrary.getState().folders.filter((f) => f.parent === id).flatMap((f) => subtreeOf(f.id))]

export async function addAssetFolder(name: string, parent?: string): Promise<string> {
  if (!canNest(parent)) throw new Error(`folders nest at most ${MAX_DEPTH} levels`)
  const row = await call<Row>('/comfyreel/folders', send('POST', { scope: 'assets', name, root: null, parent: parent ?? null }))
  if (!row) throw new Error(`no folder ${parent}`)
  useAssetLibrary.setState({ folders: [...useAssetLibrary.getState().folders, folderOf(row)] })
  return row.id
}

export async function addDefaultFolders() {
  for (const type of DEFAULT_FOLDERS) await addAssetFolder(t(`massets.type.${type}`))
}

async function patchFolder(id: string, body: object) {
  const row = await call<Row>(`/comfyreel/folders/${encodeURIComponent(id)}`, send('PATCH', body))
  if (row) useAssetLibrary.setState({ folders: useAssetLibrary.getState().folders.map((f) => (f.id === id ? folderOf(row) : f)) })
}

export const renameAssetFolder = (id: string, name: string) => patchFolder(id, { name })

export const setFolderIcon = (id: string, cover: string | null) => patchFolder(id, { cover })

export async function moveAssetFolder(id: string, parent: string | undefined) {
  if (!canMoveFolder(id, parent)) throw new Error(`cannot move ${id} into ${parent}`)
  await patchFolder(id, { root: null, parent: parent ?? null })
}

export async function removeAssetFolders(ids: string[]) {
  for (const id of ids) await call(`/comfyreel/folders/${encodeURIComponent(id)}`, { method: 'DELETE' })
  useAssetLibrary.setState({ folders: await listFolders() })
  await loadAssets()
}

export const tagList = (): string[] => [...ASSET_TYPES, ...useAssetLibrary.getState().tags]

export const tagLabel = (tag: string) => (ASSET_TYPES.includes(tag as AssetType) ? t(`massets.type.${tag}`) : tag)

export const tagClash = (name: string) => tagList().find((x) => x === name || tagLabel(x) === name)

export async function addAssetTag(name: string) {
  const { tags } = useAssetLibrary.getState()
  useAssetLibrary.setState({ tags: [...tags, name] })
  await writePref(TAGS, [...tags, name])
}
