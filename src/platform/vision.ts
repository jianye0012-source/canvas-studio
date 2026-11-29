import { ask } from './llm'

const SYSTEM = 'You locate things in pictures. Answer only with JSON: {"boxes": [[x0, y0, x1, y1], ...]} in coordinates from 0 to 1000 of the picture width and height, left to right. Answer {"boxes": []} when there is none.'

/**
 * Boxes around what the text names, found by the vision model of the channels (in place of ComfyReel's SAM detector).
 * Returns pixel boxes [x0, y0, x1, y1] for a picture of w × h.
 */
export async function detectBoxes(image: string, what: string, w: number, h: number): Promise<number[][]> {
  const raw = await ask(`Find every ${what} in this picture.`, SYSTEM, [image])
  const json = /\{[\s\S]*\}/.exec(raw)?.[0] ?? '{"boxes":[]}'
  let boxes: unknown
  try { boxes = JSON.parse(json).boxes } catch { boxes = [] }
  if (!Array.isArray(boxes)) return []
  return boxes
    .filter((b): b is number[] => Array.isArray(b) && b.length === 4 && b.every((v) => typeof v === 'number'))
    .map(([x0, y0, x1, y1]) => [Math.round((Math.min(x0, x1) / 1000) * w), Math.round((Math.min(y0, y1) / 1000) * h), Math.round((Math.max(x0, x1) / 1000) * w), Math.round((Math.max(y0, y1) / 1000) * h)])
    .filter(([x0, y0, x1, y1]) => x1 > x0 && y1 > y0)
}

/**
 * A selection mask (white on black) for a click or a box on a picture, in place of ComfyReel's SAM: a box is taken as drawn;
 * a click takes the box of the object the vision model finds under it, or a disc around the click.
 */
export async function selectionMask(src: string, w: number, h: number, target: { box: { x: number; y: number; width: number; height: number } } | { points: { x: number; y: number }[] }): Promise<string> {
  const { mediaOp } = await import('./gateway/tasks')
  if ('box' in target) return (await mediaOp('image.mask', { width: w, height: h, rects: [target.box] }))[0]
  const [p] = target.points
  const found = await detectBoxes(src, 'distinct object', w, h).catch(() => [])
  const hits = found.filter(([x0, y0, x1, y1]) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1)
  const best = hits.sort((a, b) => (a[2] - a[0]) * (a[3] - a[1]) - (b[2] - b[0]) * (b[3] - b[1]))[0]
  if (best) return (await mediaOp('image.mask', { width: w, height: h, rects: [{ x: best[0], y: best[1], width: best[2] - best[0], height: best[3] - best[1] }] }))[0]
  return (await mediaOp('image.mask', { width: w, height: h, circles: [{ x: p.x, y: p.y, r: Math.round(Math.min(w, h) * 0.06) }] }))[0]
}
