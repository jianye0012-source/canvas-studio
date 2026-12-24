import { t } from '../platform/i18n'
import type { AssetFolder } from './assetLibrary'
import type { MediaAsset } from './assets'

export const PICK_MAX = 300

export type Entry = { folder: AssetFolder; asset?: undefined } | { asset: MediaAsset; folder?: undefined }

const known = (folders: AssetFolder[], id: string | undefined) => (id && folders.some((f) => f.id === id) ? id : undefined)

export const placeOf = (a: MediaAsset, folders: AssetFolder[]) => known(folders, a.folder)

export function entriesIn(parent: string | undefined, assets: MediaAsset[], folders: AssetFolder[]): Entry[] {
  const list: [number, Entry][] = [
    ...folders.filter((f) => f.parent === parent).map((f): [number, Entry] => [f.created, { folder: f }]),
    ...assets.filter((a) => placeOf(a, folders) === parent).map((a): [number, Entry] => [a.created, { asset: a }]),
  ]
  return list.sort((x, y) => y[0] - x[0]).map(([, e]) => e)
}

const inside = (id: string, folders: AssetFolder[]): string[] => [id, ...folders.filter((f) => f.parent === id).flatMap((f) => inside(f.id, folders))]

export const assetsUnder = (id: string, assets: MediaAsset[], folders: AssetFolder[]) => {
  const ids = inside(id, folders)
  return assets.filter((a) => ids.includes(placeOf(a, folders) ?? ''))
}

export type Check = 'checked' | 'some' | 'none'

export function checkOf(id: string, picked: string[], assets: MediaAsset[], folders: AssetFolder[]): Check {
  const held = assetsUnder(id, assets, folders)
  const on = held.filter((a) => picked.includes(a.id)).length
  return !held.length || !on ? 'none' : on === held.length ? 'checked' : 'some'
}

export function pickMore(picked: string[], more: string[]): { picked: string[]; over: boolean } {
  const next = [...picked]
  for (const id of more) {
    if (next.includes(id)) continue
    if (next.length >= PICK_MAX) return { picked: next, over: true }
    next.push(id)
  }
  return { picked: next, over: false }
}

export function groupNameOf(picked: string[], ticked: string[], assets: MediaAsset[], folders: AssetFolder[]): string | undefined {
  const whole = ticked.map((id) => [id, assetsUnder(id, assets, folders)] as const).filter(([, held]) => held.length && held.every((a) => picked.includes(a.id)))
  if (!whole.length) return undefined
  const exact = whole.find(([, held]) => held.length === picked.length)
  return exact ? folders.find((f) => f.id === exact[0])!.name : t('massets.groupName')
}

export const topFolders = (ids: string[], folders: AssetFolder[]) => ids.filter((id) => !ids.some((other) => other !== id && inside(other, folders).includes(id)))
