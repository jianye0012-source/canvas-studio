import { frameAt } from './apiVideo'
import { detectBoxes } from '../../platform/vision'
import { ask } from '../../platform/llm'
import { fill } from '../../platform/prompt'
import nounPrompt from './prompts/edit-noun.md?raw'
import areaPrompt from './prompts/edit-area.md?raw'
import type { Box } from './videoOps'

/** What selects a mark's area on the first frame: a click, a box, or a part named inside the box of the object clicked. */
export type Target = { point: [number, number] } | { box: Box } | { noun: string; scope: Box }


const POINT_BOX = 0.18

/**
 * The area a target selects on frame `at`, as a white-on-transparent canvas of the video's size, and its box; null when nothing is found.
 * Without a segmentation model the area is a box: the one drawn, the one the vision model finds for a named part, or one around a click.
 */
export async function firstFrameMask(video: string, target: Target, w: number, h: number, at = 0): Promise<{ mask: HTMLCanvasElement; box: Box } | null> {
  let box: Box | null = null
  if ('box' in target) box = target.box
  else if ('point' in target) {
    const frame = await frameAt(video, at)
    const [px, py] = target.point
    const found = await detectBoxes(frame, `object at the point ${Math.round(px * 1000)}, ${Math.round(py * 1000)} (per mille of width and height)`, w, h).catch(() => [])
    const hit = found.find(([x0, y0, x1, y1]) => px * w >= x0 && px * w <= x1 && py * h >= y0 && py * h <= y1) ?? found[0]
    box = hit ? [hit[0] / w, hit[1] / h, (hit[2] - hit[0]) / w, (hit[3] - hit[1]) / h] : [px - POINT_BOX / 2, py - POINT_BOX / 2, POINT_BOX, POINT_BOX]
  } else {
    const frame = await frameAt(video, at)
    const found = await detectBoxes(frame, target.noun, w, h).catch(() => [])
    const [sx, sy, sw, sh] = target.scope
    const inside = found.filter(([x0, y0, x1, y1]) => (x0 + x1) / 2 / w >= sx && (x0 + x1) / 2 / w <= sx + sw && (y0 + y1) / 2 / h >= sy && (y0 + y1) / 2 / h <= sy + sh)
    const hit = inside[0] ?? found[0]
    box = hit ? [hit[0] / w, hit[1] / h, (hit[2] - hit[0]) / w, (hit[3] - hit[1]) / h] : target.scope
  }
  if (!box) return null
  const clamp = (v: number) => Math.max(0, Math.min(1, v))
  const [x, y, bw, bh] = [clamp(box[0]), clamp(box[1]), Math.min(1 - clamp(box[0]), box[2]), Math.min(1 - clamp(box[1]), box[3])]
  const mask = document.createElement('canvas')
  mask.width = w
  mask.height = h
  const g = mask.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(x * w, y * h, bw * w, bh * h)
  return { mask, box: [x, y, bw, bh] }
}

const SYSTEM = fill(nounPrompt)
const AREA_SYSTEM = fill(areaPrompt)

/**
 * What an edit instruction changes, as the short English noun the segmenter knows, and what it becomes in English with its colour first
 * (把灰色西装外套改成红色皮夹克: jacket, a glossy red leather jacket); H3 keeps a colour better when it reads it in English.
 */
export async function editTarget(instruction: string): Promise<{ noun: string; look: string }> {
  const text = await ask(instruction, SYSTEM)
  const found = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as { noun?: unknown; look?: unknown }
  const noun = (typeof found.noun === 'string' ? found.noun : '').trim().toLowerCase()
  if (!/^[a-z][a-z -]{0,40}$/.test(noun)) throw new Error(`no noun in "${text}"`)
  return { noun, look: typeof found.look === 'string' ? found.look.trim() : '' }
}

/**
 * What a marked area shows after an edit, as an English description of the picture (窗外改成冬天下雪的街道: outside the window it is now
 * a winter street in heavy snowfall...). H3 draws what it reads; an order in Chinese left the area dark or filled it with something else.
 */
export async function areaLook(instruction: string): Promise<string> {
  const text = await ask(instruction, AREA_SYSTEM)
  const found = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as { look?: unknown }
  const look = typeof found.look === 'string' ? found.look.trim() : ''
  if (!look) throw new Error(`no look in "${text}"`)
  return look
}
