import { create } from 'zustand'

import { listItems, syncItems } from '../platform/gateway/userStore'
import { shortId } from '../platform/id'
import { isHex } from './color'
import type { Palette } from './direction'

export interface SavedPalette { id: string; name: string; colors: string[] }

export const usePalettes = create<{ saved: SavedPalette[]; loaded: boolean }>(() => ({ saved: [], loaded: false }))

export async function loadPalettes() {
  if (usePalettes.getState().loaded) return
  const saved = await listItems<SavedPalette>('palettes')
  usePalettes.setState({ saved: saved.filter((p) => Array.isArray(p.colors) && p.colors.every(isHex)), loaded: true })
}

function store(saved: SavedPalette[]) {
  const before = usePalettes.getState().saved
  usePalettes.setState({ saved })
  void syncItems('palettes', before, saved)
}

export function savePalette(name: string, colors: string[]): Palette {
  const p = { id: `my:${shortId()}`, name, colors }
  store([p, ...usePalettes.getState().saved])
  return p
}

export function deletePalette(id: string) {
  store(usePalettes.getState().saved.filter((p) => p.id !== id))
}
