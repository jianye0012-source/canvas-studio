import { REF_KINDS, type RefKind } from '../generation/refs'
import { assetMedia, type AssetMedia, type MediaAsset } from './assets'

export type Room = Record<RefKind, { used: number; limit: number }>

export interface Segment { kind: RefKind; selected: number; max: number }

export const pickCandidate = (a: MediaAsset): AssetMedia | null => assetMedia({ ...a, items: a.items.slice(0, 1) })[0] ?? null

const counted = (picked: MediaAsset[]) => {
  const n: Record<RefKind, number> = { image: 0, video: 0, audio: 0 }
  for (const a of picked) {
    const c = pickCandidate(a)
    if (c) n[c.kind] += 1
  }
  return n
}

export function pickVerdict(a: MediaAsset, picked: MediaAsset[], room: Room): 'ok' | 'limit' | 'unsupported' {
  const c = pickCandidate(a)
  if (!c || !room[c.kind].limit) return 'unsupported'
  return room[c.kind].used + counted(picked)[c.kind] < room[c.kind].limit ? 'ok' : 'limit'
}

export function pickSegments(picked: MediaAsset[], room: Room): Segment[] {
  const n = counted(picked)
  return REF_KINDS.map((kind) => ({ kind, selected: n[kind], max: room[kind].limit - room[kind].used }))
    .filter((s) => Number.isFinite(s.max) && s.max > 0)
}

export const atCapacity = (segments: Segment[]) => segments.length > 0 && segments.every((s) => s.selected >= s.max)
