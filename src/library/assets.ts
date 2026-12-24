import { create } from 'zustand'

import { shownName } from '../canvas/derive'
import { currentOutput, isMedia, type NodePatch, type ReelNode } from '../canvas/store'
import type { Kind } from '../generation/models'
import { call, send } from '../platform/gateway/api'
import { t } from '../platform/i18n'
import { listItems, syncItems } from '../platform/gateway/userStore'
import { shortId } from '../platform/id'
import type { MediaKind } from '../ui/files'

export type AssetType = 'character' | 'scene' | 'prop' | 'style' | 'audio' | 'other'

export const ASSET_TYPES: AssetType[] = ['character', 'scene', 'prop', 'style', 'audio', 'other']

export interface AssetItem { type: Kind; data: NodePatch; addedAt: number }

export interface MediaAsset {
  id: string
  name: string
  type: AssetType
  cover?: string
  folder?: string
  tags?: string[]
  items: AssetItem[]
  created: number
}

export interface Draft { key: string; name: string; item: AssetItem; cover?: string }

export interface SubjectPrefill { images?: string[]; video?: string }

export const NAME_MAX = 50

const LIVE = ['job', 'error', 'errorDetail', 'retryOn', 'failedJob'] as const

const filled = (n: ReelNode) => n.data.outputs.some((u) => !!u.trim())

export const assetReady = (n: ReelNode) => (isMedia(n) ? filled(n) : n.type === 'text' ? !!n.data.text.trim() : n.type === 'script')

export const canSaveAsset = (n: ReelNode) => !n.data.job && n.type !== 'script' && assetReady(n)

export const canCreateSubject = (n: ReelNode) => !n.data.job && (n.type === 'image' || n.type === 'video') && filled(n)

export function subjectPrefill(n: ReelNode): SubjectPrefill {
  const src = currentOutput(n)!
  if (n.type === 'video') return { video: src }
  return { images: [src, ...n.data.outputs.filter((u) => u.trim() && u !== src)].slice(0, 4) }
}

const NAMED: Kind[] = ['image', 'video', 'audio', 'text', 'script']

const defaultName = (type: Kind) => t(`massets.default.${NAMED.includes(type) ? type : 'unnamed'}`)

const assetItem = (n: ReelNode): AssetItem => ({
  type: n.type,
  data: Object.fromEntries(Object.entries(n.data).filter(([k]) => !(LIVE as readonly string[]).includes(k))) as NodePatch,
  addedAt: Date.now(),
})

export const draftOf = (n: ReelNode): Draft => ({
  key: n.id,
  name: (shownName(n.data) || defaultName(n.type)).slice(0, NAME_MAX),
  item: assetItem(n),
  cover: n.type === 'image' || n.type === 'video' ? currentOutput(n) ?? undefined : undefined,
})

export const mediaDraft = (key: string, kind: MediaKind, url: string, name: string): Draft => ({
  key,
  name: (name || defaultName(kind)).slice(0, NAME_MAX),
  item: { type: kind, data: { name, outputs: [url] }, addedAt: Date.now() },
  cover: kind === 'audio' ? undefined : url,
})

export const typeOfTags = (tags: string[], fallback: AssetType) => ASSET_TYPES.find((x) => tags.includes(x)) ?? fallback

export type AssetLook = 'image' | 'video' | 'audio' | 'text' | 'script' | 'none'

export function assetLook(a: MediaAsset): AssetLook {
  const kind = a.items[0]?.type
  if (kind === 'audio' || kind === 'text' || kind === 'script') return kind
  if (!a.cover) return 'none'
  return kind === 'video' ? 'video' : 'image'
}

export interface AssetMedia { kind: 'image' | 'video' | 'audio'; src: string }

const shown = (data: NodePatch) => data.outputs?.[data.current ?? 0] ?? data.outputs?.[0]

export const assetMedia = (a: MediaAsset): AssetMedia[] => a.items.flatMap((i) => {
  const src = shown(i.data)
  return src && (i.type === 'image' || i.type === 'video' || i.type === 'audio') ? [{ kind: i.type, src }] : []
})

export const assetPrompt = (a: MediaAsset) => a.items.map((i) => i.data.prompt?.trim()).find(Boolean) ?? ''

export const assetText = (a: MediaAsset) => a.items.filter((i) => i.type === 'text').map((i) => i.data.text ?? '').join('\n\n').trim()

export const matchesAsset = (a: MediaAsset, query: string, tags: string[]) =>
  (!query.trim() || a.name.toLowerCase().includes(query.trim().toLowerCase())) && (!tags.length || tags.some((x) => a.tags?.includes(x)))

export const useAssets = create<{ assets: MediaAsset[] }>(() => ({ assets: [] }))

const typeNames = (types: string[]) => Object.fromEntries(types.map((x) => [x, t(`massets.type.${x}`)]))

export const importSubjects = () => call('/comfyreel/media-assets/import-subjects', send('POST', {
  folders: { ...typeNames(['character', 'scene', 'prop', 'other']), effect: t('library.kind.effect') },
  tags: typeNames(ASSET_TYPES),
}))

export async function loadAssets() {
  useAssets.setState({ assets: await listItems<MediaAsset>('media-assets') })
}

async function saveAssets(assets: MediaAsset[]) {
  const before = useAssets.getState().assets
  useAssets.setState({ assets })
  await syncItems('media-assets', before, assets)
}

export async function addAssets(parts: Omit<MediaAsset, 'id' | 'created'>[]): Promise<string[]> {
  await loadAssets()
  const now = Date.now()
  const added = parts.map((part) => ({ ...part, id: shortId(), created: now }))
  await saveAssets([...added, ...useAssets.getState().assets])
  return added.map((a) => a.id)
}

export async function updateAssets(ids: string[], fn: (a: MediaAsset) => MediaAsset) {
  await loadAssets()
  await saveAssets(useAssets.getState().assets.map((a) => (ids.includes(a.id) ? fn(a) : a)))
}

export async function removeAssets(ids: string[]) {
  await saveAssets(useAssets.getState().assets.filter((a) => !ids.includes(a.id)))
}

export const renameAsset = (id: string, name: string) => updateAssets([id], (a) => ({ ...a, name: name.slice(0, NAME_MAX) }))

export const moveAssets = (ids: string[], folder: string | undefined) => updateAssets(ids, ({ folder: _, ...a }) => (folder ? { ...a, folder } : a))

export const tagAssets = (ids: string[], tag: string, on: boolean) => updateAssets(ids, (a) => {
  const tags = on ? [...new Set([...(a.tags ?? []), tag])] : (a.tags ?? []).filter((x) => x !== tag)
  return { ...a, tags: tags.length ? tags : undefined }
})

export const retagAssets = (ids: string[], tag: string) => updateAssets(ids, (a) => ({ ...a, tags: [tag], type: typeOfTags([tag], a.type) }))
