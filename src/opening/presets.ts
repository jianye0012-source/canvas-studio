import { create } from 'zustand'

import { listItems, syncItems } from '../platform/gateway/userStore'
import { t } from '../platform/i18n'
import { shortId } from '../platform/id'
import { DESIGN_LOOKS, MOTION_LOOKS, type PresetLook } from './opening'
import type { Tab } from './store'

export interface OpeningPreset { id: string; type: Tab; name: string; content: string; refs: string[]; official?: boolean }

export const usePresets = create<{ custom: OpeningPreset[] }>(() => ({ custom: [] }))

export async function loadPresets() {
  usePresets.setState({ custom: await listItems<OpeningPreset>('opening-presets') })
}

async function store(custom: OpeningPreset[]) {
  const before = usePresets.getState().custom
  usePresets.setState({ custom })
  await syncItems('opening-presets', before, custom)
}

export async function savePreset(type: Tab, part: { id?: string; name: string; content: string; refs: string[] }): Promise<string> {
  const id = part.id ?? shortId()
  const { custom } = usePresets.getState()
  const next = { ...part, id, type }
  await store(part.id ? custom.map((p) => (p.id === id ? next : p)) : [...custom, next])
  return id
}

export async function deletePreset(id: string) {
  await store(usePresets.getState().custom.filter((p) => p.id !== id))
}

const LOOKS: Record<Tab, Record<string, string>> = { design: DESIGN_LOOKS, motion: MOTION_LOOKS }

export function presetsFor(type: Tab, custom: OpeningPreset[]): OpeningPreset[] {
  const official = Object.entries(LOOKS[type]).map(([id, content]) => ({ id, type, name: t(`op.${type}.${id}`), content, refs: [], official: true }))
  return [{ id: 'default', type, name: t('op.presetDefault'), content: '', refs: [], official: true }, ...official, ...custom.filter((p) => p.type === type)]
}

export function lookOf(type: Tab, id: string): PresetLook | null {
  const p = presetsFor(type, usePresets.getState().custom).find((x) => x.id === id)
  return p && p.id !== 'default' ? { content: p.content, refs: p.refs } : null
}
