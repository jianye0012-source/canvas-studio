import { create } from 'zustand'

import { findFaces } from '../facePick'
import { t } from '../../../platform/i18n'
import { loadImage, uploadCanvas } from '../../../platform/media'
import { ask } from '../../../ui/ask'
import { toast } from '../../../ui/Toast'
import { useTool } from '../../mode'

export const EMOTIONS = [
  'elated', 'eager', 'astonished', 'frightened', 'furious',
  'delighted', 'playful', 'intent', 'anxious', 'smouldering',
  'happy', 'proud', 'composed', 'suspicious', 'disgusted',
  'content', 'tender', 'pensive', 'sorrowful', 'sullen',
  'serene', 'wistful', 'weary', 'lonely', 'tearful',
]
const SAMPLES = import.meta.glob<string>('../../../assets/mood/*.webp', { eager: true, query: '?url', import: 'default' })
export const sampleOf = (key: string): string | undefined => SAMPLES[`../../../assets/mood/${key}.webp`]
export const COLS = Math.floor(Math.sqrt(EMOTIONS.length))
export const ROWS = Math.ceil(EMOTIONS.length / COLS)
export const CENTER = { row: Math.floor(ROWS / 2), col: Math.floor(COLS / 2) }
export const MAX_ROLES = 1

export interface Cell { row: number; col: number }
interface Role { url: string; bbox: number[]; emotion: Cell }

interface MoodState {
  src: string
  size: [number, number]
  phase: 'detect' | 'pick' | 'panel' | 'crop'
  faces: number[][]
  roles: Role[]
  active: number
  saving: boolean
  set: (part: Partial<Omit<MoodState, 'set'>>) => void
}

export const useMood = create<MoodState>((set) => ({ src: '', size: [0, 0], phase: 'detect', faces: [], roles: [], active: 0, saving: false, set }))

let token = 0

export async function startMood(src: string) {
  const mine = ++token
  useMood.setState({ src, size: [0, 0], phase: 'detect', faces: [], roles: [], active: 0, saving: false })
  try {
    const img = await loadImage(src)
    const faces = await findFaces(src, img.naturalWidth, img.naturalHeight)
    if (mine === token) useMood.setState({ size: [img.naturalWidth, img.naturalHeight], faces, phase: 'pick' })
  } catch {
    if (mine !== token) return
    toast(t('p2.mood.detectFailed'), true)
    useMood.setState({ faces: [], phase: 'pick' })
  }
}

export function stopMood() {
  token++
  useMood.setState({ phase: 'detect', faces: [], roles: [], active: 0 })
}

export function cancelDetect() {
  token++
  useTool.getState().close()
}

export async function addRole(bbox: number[]) {
  const { src, roles, set } = useMood.getState()
  set({ phase: 'panel', saving: true })
  try {
    const img = await loadImage(src)
    const [x0, y0, x1, y1] = bbox
    const c = document.createElement('canvas')
    c.width = Math.max(1, x1 - x0)
    c.height = Math.max(1, y1 - y0)
    c.getContext('2d')!.drawImage(img, x0, y0, c.width, c.height, 0, 0, c.width, c.height)
    const url = await uploadCanvas(c, 'mood-role.png')
    const role = { url, bbox, emotion: CENTER }
    const next = roles.length >= MAX_ROLES ? [...roles.slice(1), role] : [...roles, role]
    set({ roles: next, active: next.length - 1 })
  } finally {
    set({ saving: false })
  }
}

export async function manualAdd() {
  const { roles, saving, set } = useMood.getState()
  if (saving) return toast(t('p2.mood.saving'))
  if (roles.length >= MAX_ROLES && !(await ask({ title: t('p2.mood.replaceTitle'), message: t('p2.mood.replaceMessage') }))) return
  set({ phase: 'crop' })
}
