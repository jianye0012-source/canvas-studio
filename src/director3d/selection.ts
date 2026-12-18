import type { Composition } from './model'

export const groupOf = (c: Composition, id: string) => c.characterGroups.find((g) => g.members.some((m) => m.id === id))

export function expandGroups(c: Composition, ids: string[]): string[] {
  return [...new Set(ids.flatMap((id) => c.characterGroups.find((g) => g.id === id)?.members.map((m) => m.id) ?? [id]))]
}

/** A locked object never takes a click, and in a camera view no camera does. */
export const pickable = (c: Composition, id: string, cameraView: boolean) =>
  !(cameraView && c.cameras.some((e) => e.id === id)) && ![...c.characters, ...c.props, ...c.cameras, ...c.emptyObjects].some((e) => e.id === id && e.locked)

/** A plain click on a group member takes the whole group; Shift / Ctrl toggles the member alone among the members already selected. */
export function pickSelection(c: Composition, selected: string[], id: string | null, additive: boolean): string[] {
  if (!additive) return id ? [groupOf(c, id)?.id ?? id] : []
  if (!id) return selected
  const members = expandGroups(c, selected)
  return members.includes(id) ? members.filter((x) => x !== id) : [...members, id]
}
