import { create } from 'zustand'

import { listItems, readPref, syncItems, writePref } from '../platform/gateway/userStore'
import { t } from '../platform/i18n'
import { shortId } from '../platform/id'
import { CAMERA_PROMPTS, type VideoMode } from './models'

const PREVIEWS = import.meta.glob<string>('../assets/camera/*.webp', { eager: true, query: '?url', import: 'default' })

/** Looping preview of a built-in camera move, rendered with the 3D director's mannequin scene. */
export const cameraPreview = (key: string): string | undefined => PREVIEWS[`../assets/camera/${key}.webp`]

export const CAMERA_ANGLES: Record<string, string> = {
  birdEye: 'high-angle shot looking down on the subject',
  level: 'eye-level shot',
  overShoulder: 'over-the-shoulder shot',
  wormEye: 'low-angle shot looking up at the subject',
}

interface CustomMove { id: string; name: string; prompt: string }

interface Saved { custom: CustomMove[]; favorites: string[] }

const FAVORITES = 'camera-favorites'

export const useCameraPresets = create<Saved & { loaded: boolean }>(() => ({ custom: [], favorites: [], loaded: false }))

export async function loadCameraPresets() {
  if (useCameraPresets.getState().loaded) return
  const [custom, favorites] = await Promise.all([listItems<CustomMove>('camera-moves'), readPref<string[]>(FAVORITES, [])])
  useCameraPresets.setState({ custom, favorites, loaded: true })
}

function save(patch: Partial<Saved>) {
  const before = useCameraPresets.getState().custom
  useCameraPresets.setState(patch)
  if (patch.custom) void syncItems('camera-moves', before, patch.custom)
  if (patch.favorites) void writePref(FAVORITES, patch.favorites)
}

export const CUSTOM = 'custom:'
export const ANGLE = 'angle:'

export function addMove(name: string, prompt: string): string {
  const key = `${CUSTOM}${shortId()}`
  save({ custom: [...useCameraPresets.getState().custom, { id: key.slice(CUSTOM.length), name, prompt }] })
  return key
}

export function removeMove(key: string) {
  const { custom, favorites } = useCameraPresets.getState()
  save({ custom: custom.filter((m) => `${CUSTOM}${m.id}` !== key), favorites: favorites.filter((f) => f !== key) })
}

export function toggleCameraFavorite(key: string) {
  const { favorites } = useCameraPresets.getState()
  save({ favorites: favorites.includes(key) ? favorites.filter((f) => f !== key) : [...favorites, key] })
}

const customOf = (key: string) => useCameraPresets.getState().custom.find((m) => `${CUSTOM}${m.id}` === key)

export function cameraName(key: string): string {
  if (key.startsWith(CUSTOM)) return customOf(key)?.name ?? ''
  if (key.startsWith(ANGLE)) return t(`cam.angle.${key.slice(ANGLE.length)}`)
  return t(`camera.${key}`)
}

export async function cameraPrompt(key: string): Promise<string> {
  if (key.startsWith(ANGLE)) return CAMERA_ANGLES[key.slice(ANGLE.length)] ?? ''
  if (!key.startsWith(CUSTOM)) return CAMERA_PROMPTS[key] ?? ''
  await loadCameraPresets()
  return customOf(key)?.prompt ?? ''
}

export const CAMERA_MAX = 6
export const CAMERA_TOKEN = /\{\{CameraPreset\s+(\d+)\}\}/g

const DEFERRED = new Set<VideoMode | undefined>(['frames', 'keyframes'])

export const camerasDeferred = (mode: VideoMode | undefined) => DEFERRED.has(mode)

export const stripCameras = (prompt: string) => prompt.replace(CAMERA_TOKEN, '').trim()

export const useCameraPanel = create<{ node: string | null; replace: number | null }>(() => ({ node: null, replace: null }))

export function syncCameras(prompt: string, cameras: string[]): { prompt: string; cameras: string[] } | null {
  const used = new Set(Array.from(prompt.matchAll(CAMERA_TOKEN), (m) => Number(m[1])))
  const kept = cameras.map((key, i) => [i + 1, key] as const).filter(([n]) => used.has(n))
  if (kept.length === cameras.length) return null
  const renumber = new Map(kept.map(([n], i) => [n, i + 1]))
  return {
    prompt: prompt.replace(CAMERA_TOKEN, (_, n: string) => (renumber.has(Number(n)) ? `{{CameraPreset ${renumber.get(Number(n))}}}` : '')),
    cameras: kept.map(([, key]) => key),
  }
}

export function insertCamera(prompt: string, at: number, n: number): [string, number] {
  const token = `{{CameraPreset ${n}}}`
  const before = prompt.slice(0, at)
  const after = prompt.slice(at)
  const lead = before.length > 0 && !/[ \n]$/.test(before) ? ' ' : ''
  const trail = after.length > 0 && !/^[ \n]/.test(after) ? ' ' : ''
  return [before + lead + token + trail + after, at + lead.length + token.length + trail.length]
}

export async function withCameras(prompt: string, cameras: string[]): Promise<string> {
  const texts = await Promise.all(cameras.map(cameraPrompt))
  if (!new RegExp(CAMERA_TOKEN.source).test(prompt)) return texts.length ? `${texts.join(' ')} ${prompt}`.trim() : prompt
  return prompt.replace(CAMERA_TOKEN, (_, n: string) => texts[Number(n) - 1] ?? '').replace(/^[，,\s]+/, '')
}
