import { allMaterials } from '../generation/materials'
import { CAMERA_FIELDS, GEAR, type CameraPick } from './camera'
import { COMPOSITIONS, PALETTES, RHYTHMS } from './catalog'
import { isHex } from './color'
import { builtinPalette, type Direction, type Palette } from './direction'
import { LIGHTING, STYLING } from './looks'

type Raw = Record<string, unknown>

const FIELDS = ['style', 'lighting', 'styling', 'palette', 'composition', 'camera', 'rhythm']

function pickId(field: string, value: unknown, ids: string[]): string {
  const v = String(value)
  if (!ids.includes(v)) throw new Error(`unknown ${field} ${JSON.stringify(value)}; valid: ${ids.join(', ')}`)
  return v
}

function parsePalette(value: unknown): Palette {
  if (typeof value === 'string') {
    const p = builtinPalette(value)
    if (!p) throw new Error(`unknown palette ${JSON.stringify(value)}; valid: ${PALETTES.map((x) => x.id).join(', ')}, or a list of #rrggbb colours`)
    return p
  }
  const obj = Array.isArray(value) ? { colors: value } : (value as Raw)
  const colors = Array.isArray(obj?.colors) ? obj.colors : []
  if (!colors.length || colors.length > 12 || !colors.every(isHex)) throw new Error('palette colors must be 1-12 colours written #rrggbb')
  const grade = typeof obj.grade === 'number' ? { grade: Math.min(1, Math.max(0, obj.grade)) } : {}
  return { ...(typeof obj.name === 'string' && obj.name ? { name: obj.name } : {}), colors: colors.map((c) => (c as string).toLowerCase()), ...grade }
}

function parseCamera(value: unknown): CameraPick {
  const raw = (value && typeof value === 'object' ? value : {}) as Raw
  const unknown = Object.keys(raw).filter((k) => !CAMERA_FIELDS.includes(k as never))
  if (unknown.length) throw new Error(`unknown camera keys ${unknown.join(', ')}; valid: ${CAMERA_FIELDS.join(', ')}`)
  const out: CameraPick = {}
  for (const f of CAMERA_FIELDS) {
    const v = raw[f]
    if (v === undefined) continue
    if (v === null || v === 'auto') {
      Object.assign(out, { [f]: undefined })
      continue
    }
    const hit = GEAR[f].find((g) => String(g.id).toLowerCase() === String(v).toLowerCase())
    if (!hit) throw new Error(`unknown camera ${f} ${JSON.stringify(v)}; valid: auto, ${GEAR[f].map((g) => g.id).join(', ')}`)
    Object.assign(out, { [f]: hit.id })
  }
  return out
}

export function parseDirection(raw: unknown, current: Direction = {}, video = true): Direction {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('direction must be an object')
  const r = raw as Raw
  const unknown = Object.keys(r).filter((k) => !FIELDS.includes(k))
  if (unknown.length) throw new Error(`unknown direction keys ${unknown.join(', ')}; valid: ${FIELDS.join(', ')}`)
  if (r.rhythm != null && !video) throw new Error('rhythm is for video nodes only')
  const next: Direction = { ...current }
  const set = <K extends keyof Direction>(key: K, parse: (v: unknown) => Direction[K]) => {
    if (!(key in r)) return
    if (r[key] === null || r[key] === '') delete next[key]
    else next[key] = parse(r[key])
  }
  set('style', (v) => pickId('style', v, allMaterials().filter((m) => m.kind === 'style').map((m) => m.id)))
  set('lighting', (v) => pickId('lighting', v, Object.keys(LIGHTING)))
  set('styling', (v) => pickId('styling', v, Object.keys(STYLING)))
  set('palette', parsePalette)
  set('composition', (v) => pickId('composition', v, COMPOSITIONS.map((c) => c.id)))
  set('rhythm', (v) => pickId('rhythm', v, RHYTHMS.map((x) => x.id)))
  set('camera', (v) => {
    const merged = { ...current.camera, ...parseCamera(v) }
    return Object.fromEntries(Object.entries(merged).filter(([, x]) => x !== undefined)) as CameraPick
  })
  if (next.camera && !CAMERA_FIELDS.some((f) => next.camera![f] !== undefined)) delete next.camera
  return next
}

export const directionCatalog = () => ({
  styles: allMaterials().filter((m) => m.kind === 'style').map((m) => ({ id: m.id, prompt: m.prompt || undefined, lora: m.lora })),
  lighting: Object.keys(LIGHTING),
  styling: Object.keys(STYLING),
  palettes: PALETTES.map((p) => ({ id: p.id, colors: p.colors })),
  compositions: COMPOSITIONS.map((c) => ({ id: c.id, prompt: c.prompt })),
  rhythms: RHYTHMS.map((r) => ({ id: r.id, prompt: r.prompt })),
  camera: Object.fromEntries(CAMERA_FIELDS.map((f) => [f, GEAR[f].map((g) => g.id)])),
  note: 'settings.direction on image and video nodes (rhythm on video only), or the settings of a look node (add_node kind look) wired into several nodes. '
    + 'Fields: style (style id), lighting, styling, palette (palette id, a list of #rrggbb colours or {name, colors, grade}; '
    + 'grade 0-1, default 0.5, shifts the colours of the result toward the palette after generating, 0 = prompt only), composition, rhythm, '
    + 'camera {body, lens, focal, aperture}, each camera key optional (left out = auto). update_node merges direction into the current one; null removes a field. '
    + 'A node\'s own direction overrides a wired look field by field.',
})
