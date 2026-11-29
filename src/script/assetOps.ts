import { unbindAsset } from './assetGen'
import type { EntityRef } from './entityRefs'
import { t } from '../platform/i18n'
import { shortId } from '../platform/id'
import { assetNode, scriptOf, shotKey, type Asset, type AssetKind, type Script, type Shot } from './script'
import { useReel } from '../canvas/store'
import { updateScript } from './stages'

export const LISTS = { character: 'characters', scene: 'scenes', prop: 'props' } as const

const PREFIX = { character: 'c', scene: 's', prop: 'p' }

const TEXT_FIELDS = ['plot', 'dialogue', 'lighting', 'emotion', 'audio', 'camera', 'imagePrompt', 'videoPrompt'] as const

export interface Hit { shot: number; field: string; before: string }

export const newAsset = (kind: AssetKind): Asset => ({ id: `${PREFIX[kind]}${shortId()}`, name: '', description: '' })

const refers = (a: Asset) => (r: string) => r === a.id || r === a.name

export const referencing = (script: Script, kind: AssetKind, a: Asset) => script.shots.filter((s) => (s[LISTS[kind]] ?? []).some(refers(a)))

export function textHits(script: Script, name: string): Hit[] {
  if (!name) return []
  return script.shots.flatMap((s) => TEXT_FIELDS.filter((f) => s[f].includes(name)).map((f) => ({ shot: s.number, field: f, before: s[f] })))
}

const swapRefs = (refs: string[] = [], a: Asset, to: string | null) => [...new Set(refs.flatMap((r) => (refers(a)(r) ? (to ? [to] : []) : [r])))]

function rewrite(s: Shot, kind: AssetKind, a: Asset, to: string | null, text?: [string, string]): Shot {
  const id = to === null ? null : to === a.name && to !== a.id ? a.id : to
  const swap = (v: string) => (text ? v.split(text[0]).join(text[1]) : v)
  const move = (refs?: EntityRef[]) => refs?.flatMap((r) => (r.asset !== a.id ? [r] : id ? [{ text: swap(r.text), asset: id }] : []))
  const out: Shot = {
    ...s,
    [LISTS[kind]]: swapRefs(s[LISTS[kind]], a, to),
    plotRefs: move(s.plotRefs),
    imageRefs: move(s.imageRefs),
    videoRefs: move(s.videoRefs),
    lines: s.lines?.map((l) => ({ ...l, text: swap(l.text), speaker: l.speaker === a.id ? id ?? undefined : l.speaker, refs: move(l.refs) })),
    voiceover: s.voiceover && swap(s.voiceover),
  }
  if (text) for (const f of TEXT_FIELDS) out[f] = out[f].split(text[0]).join(text[1])
  return out
}

export function saveAsset(nodeId: string, kind: AssetKind, asset: Asset) {
  updateScript(nodeId, (s) => {
    const list = s[LISTS[kind]] ?? []
    return { ...s, [LISTS[kind]]: list.some((a) => a.id === asset.id) ? list.map((a) => (a.id === asset.id ? asset : a)) : [...list, asset] }
  })
}

export function renameAsset(nodeId: string, kind: AssetKind, a: Asset, name: string) {
  const bound = assetNode(nodeId, a.id)
  if (bound && bound.data.name === a.name) useReel.getState().patch(bound.id, { name })
  updateScript(nodeId, (s) => ({
    ...s,
    [LISTS[kind]]: (s[LISTS[kind]] ?? []).map((x) => (x.id === a.id ? { ...x, name } : x)),
    shots: s.shots.map((x) => rewrite(x, kind, a, a.id, a.name ? [a.name, name] : undefined)),
  }))
}

export function deleteAsset(nodeId: string, kind: AssetKind, a: Asset, clear: boolean) {
  unbindAsset(nodeId, a.id)
  updateScript(nodeId, (s) => ({
    ...s,
    [LISTS[kind]]: (s[LISTS[kind]] ?? []).filter((x) => x.id !== a.id),
    shots: s.shots.map((x) => rewrite(x, kind, a, clear || !a.name ? null : a.name)),
  }))
}

export function mergeAsset(nodeId: string, kind: AssetKind, from: Asset, into: Asset, replace: boolean) {
  unbindAsset(nodeId, from.id)
  const description = replace || !from.description || into.description.includes(from.description) ? into.description : [into.description, from.description].filter(Boolean).join('\n')
  updateScript(nodeId, (s) => ({
    ...s,
    [LISTS[kind]]: (s[LISTS[kind]] ?? []).filter((x) => x.id !== from.id).map((x) => (x.id === into.id ? { ...x, description } : x)),
    shots: s.shots.map((x) => rewrite(x, kind, from, into.id, replace && from.name ? [from.name, into.name] : undefined)),
  }))
}

export function splitAsset(nodeId: string, kind: AssetKind, a: Asset, keys: string[], name: string): boolean {
  const script = scriptOf(nodeId)
  const picked = new Set(referencing(script!, kind, a).map(shotKey).filter((k) => keys.includes(k)))
  if (!picked.size) return false
  const part = { ...newAsset(kind), name: name.trim() || t('assetedit.splitName', a.name), description: a.description }
  updateScript(nodeId, (s) => {
    const list = s[LISTS[kind]] ?? []
    const at = list.findIndex((x) => x.id === a.id) + 1
    return {
      ...s,
      [LISTS[kind]]: [...list.slice(0, at), part, ...list.slice(at)],
      shots: s.shots.map((x) => (picked.has(shotKey(x)) ? rewrite(x, kind, a, part.id) : x)),
    }
  })
  return true
}
