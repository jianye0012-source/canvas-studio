import { materialOf } from '../generation/materials'
import { CAMERA_FIELDS, cameraPrompt, type CameraPick } from './camera'
import { COMPOSITIONS, PALETTES } from './catalog'
import { colorName, isHex } from './color'
import { LIGHTING, STYLING } from './looks'
import { rhythmPrompt } from './rhythm'

export interface Palette { id?: string; name?: string; colors: string[]; grade?: number }

export interface Direction {
  style?: string
  lighting?: string
  styling?: string
  palette?: Palette
  composition?: string
  rhythm?: string
  camera?: CameraPick
}

export type Category = 'style' | 'palette' | 'composition' | 'camera' | 'rhythm'

export const CATEGORIES: Category[] = ['style', 'palette', 'composition', 'camera', 'rhythm']

export const categoriesFor = (kind: string | undefined): Category[] => (kind === 'image' ? CATEGORIES.slice(0, 4) : CATEGORIES)

const FIELDS: Record<Category, (keyof Direction)[]> = {
  style: ['style', 'lighting', 'styling'],
  palette: ['palette'],
  composition: ['composition'],
  camera: ['camera'],
  rhythm: ['rhythm'],
}

const cameraSet = (c: CameraPick | undefined) => !!c && CAMERA_FIELDS.some((f) => c[f] !== undefined)

export function hasCategory(d: Direction | undefined, c: Category): boolean {
  if (!d) return false
  return c === 'camera' ? cameraSet(d.camera) : FIELDS[c].some((f) => d[f] !== undefined)
}

export function withoutCategory(d: Direction, c: Category): Direction {
  const next = { ...d }
  for (const f of FIELDS[c]) delete next[f]
  return next
}

export function onlyCategory(d: Direction, c: Category): Direction {
  return Object.fromEntries(FIELDS[c].filter((f) => d[f] !== undefined).map((f) => [f, d[f]])) as Direction
}

export const isEmpty = (d: Direction | undefined) => !CATEGORIES.some((c) => hasCategory(d, c))

export interface Wired { id: string; direction: Direction }

export interface Merged { direction: Direction; from: Partial<Record<Category, string>> }

export function mergeDirection(own: Direction = {}, wired: Wired[] = []): Merged {
  const direction: Direction = {}
  const from: Partial<Record<Category, string>> = {}
  for (const c of CATEGORIES) {
    if (c === 'camera') continue
    for (const f of FIELDS[c]) {
      if (own[f] !== undefined) {
        Object.assign(direction, { [f]: own[f] })
        continue
      }
      const source = wired.find((w) => w.direction[f] !== undefined)
      if (!source) continue
      Object.assign(direction, { [f]: source.direction[f] })
      from[c] ??= source.id
    }
  }
  const camera: CameraPick = {}
  for (const f of CAMERA_FIELDS) {
    const mine = own.camera?.[f]
    const source = mine === undefined ? wired.find((w) => w.direction.camera?.[f] !== undefined) : undefined
    const value = mine ?? source?.direction.camera?.[f]
    if (value === undefined) continue
    Object.assign(camera, { [f]: value })
    if (source) from.camera ??= source.id
  }
  if (cameraSet(camera)) direction.camera = camera
  return { direction, from }
}

const paletteColors = (p: Palette | undefined) => (p?.colors ?? []).filter(isHex)

export function palettePrompt(p: Palette | undefined): string {
  const colors = paletteColors(p)
  if (!colors.length) return ''
  return `Colour palette: ${colors.map((c) => `${colorName(c)} ${c}`).join(', ')}. `
    + 'The whole picture is colour graded to this palette: the sky, the light, the shadows, the clothes and the set all take these colours, '
    + 'the first ones covering the largest areas; leave out colours that are not in it.'
}

export const builtinPalette = (id: string): Palette | undefined => {
  const p = PALETTES.find((x) => x.id === id)
  return p && { id: p.id, colors: p.colors }
}

const sentence = (label: string, text: string | undefined) => (text ? `${label}: ${text}.` : '')

const KEEP_SCENE = 'Apply this look to the scene as written: keep the same people, their number and age, and the same place.'

export function directionPrompt(d: Direction | undefined, seconds?: number): string {
  if (!d) return ''
  const style = materialOf(d.style)?.prompt
  return [
    style ? `${sentence('Style', style)} ${KEEP_SCENE}` : '',
    sentence('Lighting', d.lighting && LIGHTING[d.lighting]),
    sentence('Wardrobe and set', d.styling && STYLING[d.styling]),
    palettePrompt(d.palette),
    sentence('Composition', COMPOSITIONS.find((c) => c.id === d.composition)?.prompt),
    cameraPrompt(d.camera),
    seconds ? rhythmPrompt(d.rhythm, seconds) : '',
  ].filter(Boolean).join('\n')
}
