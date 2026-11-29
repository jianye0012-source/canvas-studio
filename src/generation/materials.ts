import { create } from 'zustand'

import { listItems, readPref, syncItems, writePref } from '../platform/gateway/userStore'
import { t } from '../platform/i18n'
import { shortId } from '../platform/id'
import { LOOKS, lookPreview } from '../direction/looks'

export type MaterialKind = 'style' | 'effect'

export interface Material { id: string; kind: MaterialKind; name: string; prompt: string; lora?: string; strength?: number; base?: string; builtin?: boolean; preview?: string; group?: string }

interface Saved { custom: Material[]; favorites: string[]; recent: string[] }

const RECENT_MAX = 24

const EFFECTS: Record<string, string> = {
  orbit: 'the camera makes a smooth 360 degree orbit around the subject',
  dollyZoom: 'dolly zoom vertigo effect: the camera pulls back while zooming in, the background stretches behind the subject',
  bulletTime: 'bullet time: the action freezes in mid-air while the camera sweeps around it in slow motion',
  crashZoom: 'sudden fast crash zoom into the subject with a whoosh',
  fpvDive: 'FPV drone dive: fast low flight that weaves through the scene and races toward the subject',
  whipPan: 'fast whip pan with motion blur that snaps onto the subject',
  craneReveal: 'crane shot rising up and over the foreground to reveal the whole scene',
  rackFocus: 'rack focus from the foreground to the subject, shallow depth of field',
  handheldChase: 'handheld chase camera running behind the subject, energetic shake',
  slowMotion: 'dramatic slow motion with floating particles and fine detail',
  timelapse: 'time-lapse: clouds, light and people move fast while the camera stays steady',
  speedRamp: 'speed ramp: real-time motion snaps into slow motion at the key moment, then speeds up again',
  throughLens: 'the camera flies through a small opening into the scene in one continuous move',
  glitch: 'VHS glitch look: CRT frame, scan lines, chromatic aberration and Y2K colours',
  filmBurn: 'film burn light leaks and grain flicker over the shot, vintage 16mm look',
  dreamGlow: 'dreamy soft glow, blooming highlights and drifting light particles',
  barrelRoll: 'the camera rolls a full turn around its lens axis while moving forward, a dizzying spin',
  lightning: 'stormy night lit by sudden lightning flashes that freeze the scene in hard white light, rain in the air',
  rain: 'heavy rain falls through the frame, wet streaks and splashes, cool overcast light',
  snow: 'soft snow drifts down through the frame, quiet blue winter light',
  spotlight: 'a single spotlight sweeps across the dark scene and comes to rest on the subject',
  impactShake: 'a heavy impact jolts the camera with a short violent shake and a flash, then everything settles',
  topDownSpin: 'top-down overhead shot that slowly spins while rising away from the subject',
  miniature: 'tilt-shift miniature look: blurred top and bottom of the frame, saturated colours, sped-up motion',
}

const EFFECT_PREVIEWS = import.meta.glob<string>('../assets/effects/*.webp', { eager: true, query: '?url', import: 'default' })

const builtins: Material[] = [
  ...LOOKS.map(({ id, prompt, group }) => ({ id, kind: 'style' as const, name: '', prompt, builtin: true, preview: lookPreview(id), group })),
  ...Object.entries(EFFECTS).map(([id, prompt]) => ({ id: `fx:${id}`, kind: 'effect' as const, name: '', prompt, builtin: true, preview: EFFECT_PREVIEWS[`../assets/effects/${id}.webp`] })),
]

export const useMaterials = create<Saved>(() => ({ custom: [], favorites: [], recent: [] }))

export async function loadMaterials() {
  const [custom, favorites, recent] = await Promise.all([listItems<Material>('materials'), readPref<string[]>('material-favorites', []), readPref<string[]>('material-recent', [])])
  useMaterials.setState({ custom, favorites, recent })
}

function save(patch: Partial<Saved>) {
  const before = useMaterials.getState().custom
  useMaterials.setState(patch)
  if (patch.custom) void syncItems('materials', before, patch.custom)
  if (patch.favorites) void writePref('material-favorites', patch.favorites)
  if (patch.recent) void writePref('material-recent', patch.recent)
}

export const allMaterials = () => [...builtins, ...useMaterials.getState().custom]

export const materialName = (m: Material) => m.name || (m.kind === 'style' ? t(`style.${m.id}`) : t(`effect.${m.id.slice(3)}`))

export const materialOf = (id: string | undefined) => (id ? allMaterials().find((m) => m.id === id) : undefined)

export function addMaterial(part: Omit<Material, 'id'>): Material {
  const m = { ...part, id: `my:${shortId()}` }
  save({ custom: [m, ...useMaterials.getState().custom] })
  return m
}

export function removeMaterial(id: string) {
  const { custom, favorites, recent } = useMaterials.getState()
  save({ custom: custom.filter((m) => m.id !== id), favorites: favorites.filter((f) => f !== id), recent: recent.filter((r) => r !== id) })
}

export function toggleMaterialFavorite(id: string) {
  const { favorites } = useMaterials.getState()
  save({ favorites: favorites.includes(id) ? favorites.filter((f) => f !== id) : [id, ...favorites] })
}

export function markUsed(id: string) {
  save({ recent: [id, ...useMaterials.getState().recent.filter((r) => r !== id)].slice(0, RECENT_MAX) })
}
