import { create } from 'zustand'

import { readPref, writePref } from '../platform/gateway/userStore'
import type { Slot } from './ui/layouts'
import type { BarKind } from './ui/tools'

export interface BarPrefs { order: string[]; hidden: string[] }

type Prefs = Partial<Record<BarKind, BarPrefs>>

const FILE = 'toolbar'

export const useToolbarPrefs = create<{ prefs: Prefs; loaded: boolean }>(() => ({ prefs: {}, loaded: false }))

let loading: Promise<void> | null = null

export function loadToolbarPrefs(): Promise<void> {
  loading ??= readPref<Prefs>(FILE, {}).then((prefs) => {
    useToolbarPrefs.setState({ prefs: prefs && typeof prefs === 'object' ? prefs : {}, loaded: true })
  }, () => { useToolbarPrefs.setState({ loaded: true }) })
  return loading
}

async function save(prefs: Prefs) {
  useToolbarPrefs.setState({ prefs })
  await writePref(FILE, prefs)
}

export const slotIds = (layout: Slot[]) => layout.flatMap((s) => (typeof s === 'string' ? [] : [s.slot]))

export function orderedIds(layout: Slot[], prefs: BarPrefs): string[] {
  const all = slotIds(layout)
  const known = prefs.order.filter((id) => all.includes(id))
  return [...known, ...all.filter((id) => !known.includes(id))]
}

export function arranged(layout: Slot[], prefs: BarPrefs | undefined): Slot[] {
  if (!prefs) return layout
  const byId = new Map(layout.flatMap((s) => (typeof s === 'string' ? [] : [[s.slot, s] as const])))
  return [...orderedIds(layout, prefs).filter((id) => !prefs.hidden.includes(id)).map((id) => byId.get(id)!), 'sep']
}

export const prefsFor = (kind: BarKind, layout: Slot[]): BarPrefs => useToolbarPrefs.getState().prefs[kind] ?? { order: slotIds(layout), hidden: [] }

export function moved(order: string[], id: string, step: number): string[] {
  const i = order.indexOf(id)
  const j = i + step
  if (i < 0 || j < 0 || j >= order.length) return order
  return order.map((x, k) => (k === i ? order[j] : k === j ? order[i] : x))
}

export const setBar = (kind: BarKind, bar: BarPrefs) => save({ ...useToolbarPrefs.getState().prefs, [kind]: bar })

export function resetBar(kind: BarKind) {
  const { [kind]: _, ...rest } = useToolbarPrefs.getState().prefs
  return save(rest)
}
