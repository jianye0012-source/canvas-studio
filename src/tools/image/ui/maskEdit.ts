import { create } from 'zustand'
import { defaultResolution } from '../../../generation/defaults'

import { derive } from '../../../canvas/derive'
import { t } from '../../../platform/i18n'
import { loadImage, uploadCanvas } from '../../../platform/media'
import { AUTO_RATIO, ratioOf } from '../../../generation/models'
import { moveMasks } from '../moveObject'
import { selectionMask } from '../../../platform/vision'
import type { Op } from '../../ops'
import type { ReelNode } from '../../../canvas/store'
import { useTool, type MaskTool } from '../../mode'
import { subjectName } from '../../video/ui/subjectName'

export type Pt = [number, number]
export type Pen = 'point' | 'box' | 'brush' | 'eraser'
export interface Box { x: number; y: number; width: number; height: number }
export interface Stroke { pts: Pt[]; width: number; erase?: boolean; rect?: boolean }
export interface Ref { url: string; name: string }
export interface Shift { dx: number; dy: number; scale: number }
export interface Region { mask: HTMLCanvasElement; box: Box; prompt: string; name?: string; ref?: Ref; move?: Shift }
export interface Draft {
  strokes: Stroke[]
  mask: HTMLCanvasElement | null
  box: Box
  prompt: string
  name?: string
  ref?: Ref
  move?: Shift
  action?: 'modify' | 'move'
  error?: 'prompt' | 'target'
  state: 'busy' | 'failed' | 'ready'
}
type Dropped = { draft: Draft } | { region: Region }

interface MaskState {
  src: string
  w: number
  h: number
  pen: Pen
  size: number
  strokes: Stroke[]
  undone: Stroke[]
  draft: Draft | null
  regions: Region[]
  prompt: string
  notice: string
  busy: boolean
  count: number
  ratio: string
  resolution: string
  model: 'qwen' | 'lama'
  unit: number
  dropped: Dropped[]
  set: (part: Partial<MaskState>) => void
}

export const useMask = create<MaskState>((set) => ({
  src: '',
  w: 0,
  h: 0,
  pen: 'brush',
  size: 20,
  strokes: [],
  undone: [],
  draft: null,
  regions: [],
  prompt: '',
  notice: '',
  busy: false,
  count: 1,
  ratio: '16:9',
  resolution: defaultResolution(),
  model: 'qwen',
  unit: 1,
  dropped: [],
  set,
}))

const ELEMENT_BRUSH = 3
export const MIN_BOX = 12

let token = 0

export const EDIT_RATIOS = ['1:1', '4:3', '3:4', '16:9', '9:16']

export function closestRatio(w: number, h: number, list = EDIT_RATIOS): string {
  if (w <= 0 || h <= 0) return '16:9'
  const gap = (r: string) => Math.abs(Math.log(w / h) - Math.log(ratioOf(r)))
  return list.reduce((best, r) => (gap(r) < gap(best) - 1e-12 ? r : best))
}

export function startMask(src: string, pen: Pen, strokes: Stroke[] = []) {
  token++
  useMask.setState({
    src,
    w: 0,
    h: 0,
    pen,
    size: pen === 'point' ? ELEMENT_BRUSH : 20,
    strokes,
    undone: [],
    draft: null,
    regions: [],
    prompt: '',
    notice: '',
    busy: false,
    count: 1,
    ratio: '16:9',
    resolution: defaultResolution(),
    model: 'qwen',
    dropped: [],
  })
  if (src) void loadImage(src).then((img) => {
    if (useMask.getState().src === src) useMask.setState({ w: img.naturalWidth, h: img.naturalHeight, ratio: closestRatio(img.naturalWidth, img.naturalHeight) })
  })
}

export function blank(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

export function drawStrokes(g: CanvasRenderingContext2D, strokes: Stroke[]) {
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.fillStyle = g.strokeStyle = '#fff'
  for (const s of strokes) {
    g.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over'
    const [a, b] = [s.pts[0], s.pts[s.pts.length - 1]]
    if (s.rect) {
      g.fillRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]))
      continue
    }
    g.lineWidth = s.width
    g.beginPath()
    g.moveTo(a[0], a[1])
    for (const [x, y] of s.pts) g.lineTo(x, y)
    g.lineTo(b[0] + 0.01, b[1])
    g.stroke()
  }
  g.globalCompositeOperation = 'source-over'
}

export function rasterize(w: number, h: number, strokes: Stroke[]): HTMLCanvasElement {
  const c = blank(w, h)
  drawStrokes(c.getContext('2d')!, strokes)
  return c
}

export function maskOut(w: number, h: number, layers: HTMLCanvasElement[]): HTMLCanvasElement {
  const out = blank(w, h)
  const g = out.getContext('2d')!
  g.fillStyle = '#000'
  g.fillRect(0, 0, w, h)
  g.globalCompositeOperation = 'destination-out'
  layers.forEach((l) => g.drawImage(l, 0, 0))
  return out
}

function strokeBox(strokes: Stroke[], w: number, h: number): Box {
  let [x0, y0, x1, y1] = [w, h, 0, 0]
  for (const s of strokes) for (const [x, y] of s.pts) {
    const r = s.width / 2
    x0 = Math.min(x0, x - r)
    y0 = Math.min(y0, y - r)
    x1 = Math.max(x1, x + r)
    y1 = Math.max(y1, y + r)
  }
  x0 = Math.max(0, x0)
  y0 = Math.max(0, y0)
  return { x: x0, y: y0, width: Math.min(w, x1) - x0, height: Math.min(h, y1) - y0 }
}

function maskBox(c: HTMLCanvasElement): Box | null {
  const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height)
  let [x0, y0, x1, y1] = [c.width, c.height, -1, -1]
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      if (data[(y * c.width + x) * 4 + 3] < 128) continue
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }
}

export async function recognize(by: { point: Pt } | { box: Box }) {
  const { src, w, h, set } = useMask.getState()
  const mine = ++token
  const box = 'box' in by ? by.box : { x: by.point[0], y: by.point[1], width: 0, height: 0 }
  const draft: Draft = { strokes: [], mask: null, box, prompt: '', state: 'busy' }
  set({ draft, notice: '' })
  const target = 'box' in by
    ? { box: { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) } }
    : { points: [{ x: by.point[0], y: by.point[1] }] }
  try {
    const img = await loadImage(await selectionMask(src, w, h, target))
    if (mine !== token) return
    const mask = blank(w, h)
    const g = mask.getContext('2d')!
    g.drawImage(img, 0, 0, w, h)
    const data = g.getImageData(0, 0, w, h)
    for (let i = 0; i < data.data.length; i += 4) data.data.set([255, 255, 255, data.data[i]], i)
    g.putImageData(data, 0, 0)
    const found = maskBox(mask)
    set({ draft: found ? { ...draft, mask, box: found, state: 'ready' } : { ...draft, state: 'failed' } })
    if (found && 'point' in by) void subjectName(src, mask, found).then((name) => name && named(mask, name), () => undefined)
  } catch {
    if (mine === token) set({ draft: { ...draft, state: 'failed' } })
  }
}

function named(mask: HTMLCanvasElement, name: string) {
  const { draft, regions, set } = useMask.getState()
  if (draft?.mask === mask) return set({ draft: { ...draft, name } })
  set({ regions: regions.map((r) => (r.mask === mask ? { ...r, name } : r)) })
}

export function brushDraft(stroke: Stroke) {
  const { draft, w, h, set } = useMask.getState()
  const strokes = [...(draft?.strokes ?? []), stroke]
  set({ draft: { strokes, mask: null, box: strokeBox(strokes, w, h), prompt: draft?.prompt ?? '', ref: draft?.ref, action: draft?.action, state: 'ready' }, undone: [], dropped: [] })
}

export function dropDraft() {
  token++
  const { draft, dropped, set } = useMask.getState()
  set({ draft: null, undone: [], dropped: draft?.state === 'ready' ? [...dropped, { draft }] : dropped })
}

const moved = (s?: Shift) => !!s && (s.dx !== 0 || s.dy !== 0 || s.scale !== 1)

export const draftReady = (d: Draft) => (d.action === 'move' ? moved(d.move) : d.action === 'modify' && !!d.prompt.trim())

export function addDraft() {
  const { draft, regions, w, h, set } = useMask.getState()
  if (!draft?.action) return
  if (!draftReady(draft)) return set({ draft: { ...draft, error: draft.action === 'move' ? 'target' : 'prompt' } })
  set({
    draft: null,
    dropped: [],
    regions: [...regions, { mask: draft.mask ?? rasterize(w, h, draft.strokes), box: draft.box, prompt: draft.prompt.trim(), name: draft.name, ref: draft.ref, move: draft.move }],
  })
}

export function reopen(i: number) {
  const { regions, set } = useMask.getState()
  const r = regions[i]
  set({
    regions: regions.filter((_, j) => j !== i),
    draft: { strokes: [], mask: r.mask, box: r.box, prompt: r.prompt, name: r.name, ref: r.ref, move: r.move, action: r.move ? 'move' : 'modify', state: 'ready' },
  })
}

export function tooSmall({ width, height }: Box, w: number, h: number, unit: number): boolean {
  return Math.min(width, height) < Math.max(MIN_BOX * unit, 0.012 * Math.min(w, h)) || width * height < 0.0004 * w * h
}

export function undo(tool: MaskTool) {
  const { draft, regions, strokes, undone, dropped, w, h, set } = useMask.getState()
  if (tool !== 'element') {
    if (strokes.length) set({ strokes: strokes.slice(0, -1), undone: [...undone, strokes[strokes.length - 1]] })
    return
  }
  if (draft && draft.strokes.length > 1) {
    const rest = draft.strokes.slice(0, -1)
    return set({ draft: { ...draft, strokes: rest, box: strokeBox(rest, w, h) }, undone: [...undone, draft.strokes[rest.length]] })
  }
  if (draft) return dropDraft()
  if (regions.length) set({ regions: regions.slice(0, -1), dropped: [...dropped, { region: regions[regions.length - 1] }] })
}

export function redo(tool: MaskTool) {
  const { strokes, undone, draft, regions, dropped, w, h, set } = useMask.getState()
  const last = undone[undone.length - 1]
  if (tool !== 'element') return last && set({ strokes: [...strokes, last], undone: undone.slice(0, -1) })
  if (last && draft?.strokes.length) {
    const next = [...draft.strokes, last]
    return set({ draft: { ...draft, strokes: next, box: strokeBox(next, w, h) }, undone: undone.slice(0, -1) })
  }
  const back = dropped[dropped.length - 1]
  if (!back || draft) return
  set({ dropped: dropped.slice(0, -1), ...('draft' in back ? { draft: back.draft } : { regions: [...regions, back.region] }) })
}

const ROWS = ['top', 'middle', 'bottom']
const COLS = ['left', 'center', 'right']

function where(b: Box, w: number, h: number): string {
  const row = ROWS[Math.min(2, Math.floor(((b.y + b.height / 2) / h) * 3))]
  const col = COLS[Math.min(2, Math.floor(((b.x + b.width / 2) / w) * 3))]
  return `the ${row === 'middle' && col === 'center' ? 'center' : `${row} ${col}`} area`
}

export const shifted = (b: Box, s: Shift): Box => ({
  x: b.x + s.dx + (b.width * (1 - s.scale)) / 2,
  y: b.y + s.dy + (b.height * (1 - s.scale)) / 2,
  width: b.width * s.scale,
  height: b.height * s.scale,
})

function landing(r: Region, w: number, h: number): Region {
  const to = shifted(r.box, r.move!)
  const mask = blank(w, h)
  mask.getContext('2d')!.drawImage(r.mask, r.box.x, r.box.y, r.box.width, r.box.height, to.x, to.y, to.width, to.height)
  return { mask, box: to, prompt: r.prompt }
}

export async function applyMask(node: ReelNode, tool: MaskTool) {
  const { src, w, h, strokes, regions: all, prompt, count, ratio, resolution, model, set } = useMask.getState()
  set({ busy: true })
  try {
    const moves = all.filter((r) => r.move)
    const regions = [...all.filter((r) => !r.move), ...moves.filter((r) => r.prompt).map((r) => landing(r, w, h))]
    const painted = rasterize(w, h, strokes)
    const mask = await uploadCanvas(maskOut(w, h, tool === 'element' ? regions.map((r) => r.mask) : [painted]), 'mask.png')
    const area = tool === 'erase' && (model === 'qwen' || count > 1) ? maskBox(painted) : null
    const target = area ? await subjectName(src, painted, area, 'en').catch(() => '') : ''
    const refs = [...new Set(regions.flatMap((r) => (r.ref ? [r.ref.url] : [])))]
    const say = (r: Region) => `${r.name ? `the ${r.name}: ` : ''}${r.prompt}${r.ref ? `, using image ${refs.indexOf(r.ref.url) + 2} as the reference` : ''}`
    const text = tool === 'element'
      ? (regions.length === 1 ? say(regions[0]) : regions.map((r) => `in ${where(r.box, w, h)}: ${say(r)}`).join('; '))
      : prompt.trim()
    const layer = moves.length ? await moveMasks(await loadImage(src), moves.map((r) => ({ mask: r.mask, box: r.box, to: shifted(r.box, r.move!) }))) : null
    const op: Op = layer ? { type: 'moveObject', ...layer, ...(regions.length ? { mask, refs } : {}) }
      : tool === 'erase' ? { type: 'erase', mask, model, ratio, count, ...(model === 'qwen' ? { resolution } : {}), ...(target ? { target } : {}) }
        : tool === 'inpaint' ? { type: 'inpaint', mask, refs, count, ratio, resolution } : { type: 'inpaint', mask, refs }
    const aspect = tool === 'element' || ratio === AUTO_RATIO ? w / h : ratioOf(ratio)
    derive(node, 'image', { op, aspect, name: tool === 'element' ? `${node.data.name}--${t('tools.element')}` : t(`mask.${tool}`), prompt: text })
    useTool.getState().close()
  } finally {
    set({ busy: false })
  }
}
