import { create } from 'zustand'

import { listItems, syncItems } from '../platform/gateway/userStore'
import { t } from '../platform/i18n'
import { shortId } from '../platform/id'

export type PresetKind = 'image' | 'video' | 'audio' | 'text'

export type PresetGroup = 'look' | 'fix'

export interface PromptPreset { id: string; name: string; text: string; kinds: PresetKind[]; group?: PresetGroup; created?: number; own?: true }

const RECENT_KEY = 'comfyreel.promptRecent'
const RECENT_MAX = 6

const BUILT_IN: [string, PresetKind[]][] = [
  ['filmStill', ['image', 'video']],
  ['softWindow', ['image']],
  ['productHero', ['image']],
  ['neonRain', ['image', 'video']],
  ['inkWash', ['image']],
  ['slowPush', ['video']],
  ['handheldFollow', ['video']],
  ['orbitReveal', ['video']],
  ['skyTimelapse', ['video']],
  ['lofiBed', ['audio']],
  ['tenseDrone', ['audio']],
  ['tinRoofRain', ['audio']],
  ['logline', ['text']],
  ['threeActs', ['text']],
  ['shotList', ['text']],
]

const FIXES: [string, PresetKind[]][] = [
  ['handsAnatomy', ['image', 'video']],
  ['realSkin', ['image']],
  ['legibleText', ['image']],
  ['keepRest', ['image', 'video']],
  ['sameCharacter', ['image', 'video']],
  ['twoApart', ['image', 'video']],
  ['productFidelity', ['image', 'video']],
  ['lightDirection', ['image', 'video']],
  ['straightLines', ['image']],
  ['physicalMotion', ['video']],
  ['cleanFrame', ['image', 'video']],
  ['instrumentalOnly', ['audio']],
]

export const GROUPS: PresetGroup[] = ['look', 'fix']

const preset = (id: string, kinds: PresetKind[], group: PresetGroup): PromptPreset => ({ id: `b-${id}`, name: t(`plib.${id}.name`), text: t(`plib.${id}.text`), kinds, group })

export const builtIns = (): PromptPreset[] => [...BUILT_IN.map(([id, kinds]) => preset(id, kinds, 'look')), ...FIXES.map(([id, kinds]) => preset(id, kinds, 'fix'))]

export const kindFor = (type: string | undefined): PresetKind => (type === 'image' || type === 'video' || type === 'audio' ? type : 'text')

export const usePromptLibrary = create<{ own: PromptPreset[]; loaded: boolean }>(() => ({ own: [], loaded: false }))

const valid = (p: unknown): p is PromptPreset => !!p && typeof p === 'object' && typeof (p as PromptPreset).text === 'string' && typeof (p as PromptPreset).id === 'string'

export async function loadOwn() {
  const own = (await listItems<unknown>('prompt-presets')).filter(valid).map((p) => ({ ...p, name: String(p.name ?? ''), kinds: Array.isArray(p.kinds) ? p.kinds : [], own: true as const }))
  usePromptLibrary.setState({ own, loaded: true })
}

const stored = (list: PromptPreset[]) => list.map(({ own: _, ...p }) => p)

async function save(own: PromptPreset[]) {
  const before = usePromptLibrary.getState().own
  usePromptLibrary.setState({ own })
  await syncItems('prompt-presets', stored(before), stored(own))
}

export async function addOwn(name: string, text: string, kinds: PresetKind[]): Promise<string> {
  await loadOwn()
  const id = `u-${shortId()}`
  await save([{ id, name: name.trim() || text.trim().slice(0, 24), text, kinds, created: Date.now(), own: true }, ...usePromptLibrary.getState().own])
  return id
}

export const updateOwn = (id: string, patch: Partial<Pick<PromptPreset, 'name' | 'text'>>) => save(usePromptLibrary.getState().own.map((p) => (p.id === id ? { ...p, ...patch } : p)))

export const removeOwn = (id: string) => save(usePromptLibrary.getState().own.filter((p) => p.id !== id))

export function matching(list: PromptPreset[], kind: PresetKind, query: string): PromptPreset[] {
  const q = query.trim().toLowerCase()
  return list.filter((p) => (!p.kinds.length || p.kinds.includes(kind)) && (!q || p.name.toLowerCase().includes(q) || p.text.toLowerCase().includes(q)))
}

export function recentIds(): string[] {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') } catch { return [] }
}

export function markRecent(id: string) {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...recentIds().filter((x) => x !== id)].slice(0, RECENT_MAX))) } catch { }
}

export const withSeparator = (current: string, text: string) => (!current.trim() || /[\s,，。.、]$/.test(current) ? text : `, ${text}`)
