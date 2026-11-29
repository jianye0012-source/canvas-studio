import { create } from 'zustand'

import { uploadFile } from '../platform/gateway/api'
import { readPref, writePref } from '../platform/gateway/userStore'
import { shortId } from '../platform/id'
import { canvasBlob, loadImage } from '../platform/media'
import { findSurface } from '../tools/image/mockup'
import { MarkRenderer, type Decal, type Surface } from './marksGl'
import { push, useSession, working } from './session'

export interface StudioMark { id: string; asset: string; x: number; y: number; scale: number; rotation: number }

export const MARK_WIDTH = 0.05
export const SCALE_MIN = 0.05
export const SCALE_MAX = 8
const START = { x: 50, y: 14, scale: 2.2, rotation: 0 }
const UPLOADS = 'mark-uploads'
const UPLOADS_MAX = 32

const svg = (w: number, h: number, body: string) => {
  const doc = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 8}" height="${h * 8}" viewBox="0 0 ${w} ${h}">${body}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(doc)}`
}

const dots = (spots: [number, number, number][]) => spots.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="rgba(122,72,42,0.55)"/>`).join('')

const scatter = (cx: number, cy: number, rx: number, ry: number, n: number, seed: number): [number, number, number][] => Array.from({ length: n }, (_, i) => {
  const a = (i * 137.5 + seed) * (Math.PI / 180)
  const d = Math.sqrt((i + 0.5) / n)
  return [+(cx + Math.cos(a) * d * rx).toFixed(1), +(cy + Math.sin(a) * d * ry).toFixed(1), +(0.9 + ((i * 7 + seed) % 5) * 0.3).toFixed(1)]
})

const SCAR = 'M8 26 C 30 14, 58 30, 82 18 S 108 16, 114 12'

export const STICKERS: { id: string; asset: string; scale?: number }[] = [
  {
    id: 'mole',
    asset: svg(40, 40, '<defs><radialGradient id="m"><stop offset="0" stop-color="#3b2416"/>' +
      '<stop offset="0.6" stop-color="#4a2e1c" stop-opacity="0.9"/><stop offset="1" stop-color="#4a2e1c" stop-opacity="0"/></radialGradient></defs>' +
      '<circle cx="20" cy="20" r="8" fill="url(#m)"/>'),
    scale: 0.5,
  },
  {
    id: 'deepScar',
    asset: svg(120, 40, `<path d="${SCAR}" fill="none" stroke="rgba(150,70,64,0.45)" stroke-width="9" stroke-linecap="round"/>` +
      `<path d="${SCAR}" fill="none" stroke="#7d3530" stroke-width="3.5" stroke-linecap="round"/>` +
      [24, 44, 64, 84, 102].map((x) => `<path d="M${x - 3} ${x < 70 ? 14 : 10} l6 14" stroke="rgba(110,48,44,0.6)" stroke-width="1.5" stroke-linecap="round"/>`).join('')),
  },
  {
    id: 'shallowScar',
    asset: svg(120, 40, `<path d="${SCAR}" fill="none" stroke="rgba(196,120,110,0.4)" stroke-width="5" stroke-linecap="round"/>` +
      `<path d="${SCAR}" fill="none" stroke="rgba(176,96,88,0.55)" stroke-width="1.6" stroke-linecap="round"/>`),
  },
  { id: 'fullFreckles', asset: svg(200, 80, dots([...scatter(100, 40, 92, 30, 70, 11), ...scatter(100, 34, 18, 10, 12, 3)])) },
  { id: 'cheekFreckles', asset: svg(200, 80, dots([...scatter(42, 44, 32, 24, 26, 5), ...scatter(158, 44, 32, 24, 26, 17)])) },
]

interface Marks { items: StudioMark[]; active: string | null; uploads: string[]; surface: Surface | null; flat: boolean; live: boolean }

export const useStudioMarks = create<Marks>(() => ({ items: [], active: null, uploads: [], surface: null, flat: false, live: false }))

export const clearMarks = () => useStudioMarks.setState({ items: [], active: null })

export function addMark(asset: string, scale = START.scale) {
  const mark = { ...START, id: shortId(), asset, scale }
  useStudioMarks.setState(({ items }) => ({ items: [...items, mark], active: mark.id }))
}

export const updateMark = (id: string, part: Partial<StudioMark>) => useStudioMarks.setState(({ items }) => ({ items: items.map((m) => (m.id === id ? { ...m, ...part } : m)) }))

export const removeMark = (id: string) => useStudioMarks.setState(({ items }) => {
  const rest = items.filter((m) => m.id !== id)
  return { items: rest, active: rest.at(-1)?.id ?? null }
})

export async function loadUploads() {
  useStudioMarks.setState({ uploads: await readPref<string[]>(UPLOADS, []) })
}

export async function rememberUpload(url: string) {
  const uploads = [url, ...useStudioMarks.getState().uploads.filter((u) => u !== url)].slice(0, UPLOADS_MAX)
  useStudioMarks.setState({ uploads })
  await writePref(UPLOADS, uploads)
}

export function prepareSurface(photo: string) {
  if (useStudioMarks.getState().surface?.photo === photo) return
  useStudioMarks.setState({ surface: null, flat: false })
  findSurface(photo)
    .then((s) => { if (working() === photo) useStudioMarks.setState({ surface: { photo, ...s } }) })
    .catch(() => { if (working() === photo) useStudioMarks.setState({ flat: true }) })
}

async function bakeFlat(photo: string, items: StudioMark[]): Promise<Blob> {
  const base = await loadImage(photo)
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = [base.naturalWidth, base.naturalHeight]
  const g = canvas.getContext('2d')!
  g.drawImage(base, 0, 0)
  for (const m of items) {
    const img = await loadImage(m.asset)
    const w = MARK_WIDTH * m.scale * canvas.height
    const h = (w * img.naturalHeight) / img.naturalWidth
    g.save()
    g.translate((m.x / 100) * canvas.width, (m.y / 100) * canvas.height)
    g.rotate((m.rotation * Math.PI) / 180)
    g.drawImage(img, -w / 2, -h / 2, w, h)
    g.restore()
  }
  return canvasBlob(canvas)
}

export const decals = (items: StudioMark[], [w, h]: [number, number]): Decal[] => items.map((m) => ({
  asset: m.asset,
  x: m.x / 100,
  y: m.y / 100,
  width: (MARK_WIDTH * m.scale * h) / w,
  rotation: (m.rotation * Math.PI) / 180,
}))

async function bakeDepth(surface: Surface, items: StudioMark[]): Promise<Blob> {
  const base = await loadImage(surface.photo)
  const r = new MarkRenderer(document.createElement('canvas'))
  try {
    await Promise.all([r.load(surface), r.prepare(items.map((m) => m.asset))])
    const [w, h] = r.size
    r.draw(decals(items, r.size), w, h)
    const canvas = document.createElement('canvas')
    ;[canvas.width, canvas.height] = [w, h]
    const g = canvas.getContext('2d')!
    g.drawImage(base, 0, 0, w, h)
    g.drawImage(r.canvas, 0, 0)
    return await canvasBlob(canvas)
  } finally {
    r.dispose()
  }
}

export async function commitMarks() {
  const photo = working()
  const { items, surface } = useStudioMarks.getState()
  if (!items.length || useSession.getState().busy) return
  useSession.setState({ busy: true, error: '' })
  try {
    const flat = () => {
      useStudioMarks.setState({ flat: true })
      return bakeFlat(photo, items)
    }
    const blob = surface?.photo === photo ? await bakeDepth(surface, items).catch(flat) : await bakeFlat(photo, items)
    push(await uploadFile(blob, 'character-studio-mockup.png'))
    clearMarks()
  } catch (e) {
    useSession.setState({ error: e instanceof Error ? e.message : String(e) })
  } finally {
    useSession.setState({ busy: false })
  }
}
