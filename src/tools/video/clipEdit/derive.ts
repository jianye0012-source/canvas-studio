import { detectBoxes } from '../../../platform/vision'
import { loadImage, openVideo, seek, uploadCanvas } from '../../../platform/media'
import type { Box } from '../videoOps'
import { cameraMoves, changedRegion, dilate, grey, inFront, resample, WHOLE, withFootprint, type Bits } from './region'

/** The time inside frame `at`, clear of its edges, where a browser seek shows that frame. */
export const frameTime = (at: number, fps: number) => (at ? (at + 0.5) / fps : 0)

function canvasOf(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

/** The reference frame of a clip at its own size, uploaded as a picture. */
export async function grabFrameAt(video: string, at: number, fps: number): Promise<string> {
  const v = await openVideo(video, 'data')
  await seek(v, frameTime(at, fps))
  const c = canvasOf(v.videoWidth, v.videoHeight)
  c.getContext('2d')!.drawImage(v, 0, 0)
  return uploadCanvas(c, 'edit-frame.png')
}

async function pixels(src: string, w: number, h: number): Promise<Uint8ClampedArray> {
  const c = canvasOf(w, h)
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(await loadImage(src), 0, 0, w, h)
  return g.getImageData(0, 0, w, h).data
}

/** A mask picture as bits: opaque, bright pixels are on (white on transparent or white on black). */
export async function maskBits(src: string, w: number, h: number): Promise<Bits> {
  const data = await pixels(src, w, h)
  return Uint8Array.from({ length: w * h }, (_, p) => (data[p * 4 + 3] > 127 && data[p * 4] > 127 ? 1 : 0))
}

/** Bits as a white-on-transparent picture: LoadImageMask reads it by its alpha or its red channel alike. */
export function bitsCanvas(bits: Bits, w: number, h: number): HTMLCanvasElement {
  const c = canvasOf(w, h)
  const g = c.getContext('2d')!
  const img = g.createImageData(w, h)
  for (let p = 0; p < bits.length; p++) if (bits[p]) img.data.set([255, 255, 255, 255], p * 4)
  g.putImageData(img, 0, 0)
  return c
}

const uploadBits = (bits: Bits, w: number, h: number, name: string) => uploadCanvas(bitsCanvas(bits, w, h), name)

/** Bits as a hole: transparent where on, opaque black elsewhere, the way LoadImageMask reads a mask by its alpha (it inverts the alpha). */
export function uploadHole(bits: Bits, w: number, h: number, name: string): Promise<string> {
  const c = canvasOf(w, h)
  const g = c.getContext('2d')!
  const img = g.createImageData(w, h)
  for (let p = 0; p < bits.length; p++) if (!bits[p]) img.data.set([0, 0, 0, 255], p * 4)
  g.putImageData(img, 0, 0)
  return uploadCanvas(c, name)
}

const MAX_PEOPLE = 4

/** The box of the object at a point of a frame, as the vision model finds it: a part named inside it is found on that object, not elsewhere. */
export async function scopeOf(frame: string, point: [number, number], size: [number, number]): Promise<Box | undefined> {
  const [w, h] = size
  const [px, py] = point
  const found = await detectBoxes(frame, 'distinct object', w, h).catch(() => [])
  const hits = found.filter(([x0, y0, x1, y1]) => px * w >= x0 && px * w <= x1 && py * h >= y0 && py * h <= y1)
  const best = hits.sort((a, b) => (a[2] - a[0]) * (a[3] - a[1]) - (b[2] - b[0]) * (b[3] - b[1]))[0]
  return best ? [best[0] / w, best[1] / h, (best[2] - best[0]) / w, (best[3] - best[1]) / h] : undefined
}

/** Each person on a frame, as a box-shaped mask, largest first. */
async function peopleOn(frame: string, w: number, h: number): Promise<Bits[]> {
  const boxes = await detectBoxes(frame, 'person', w, h)
  const found = boxes.map(([x0, y0, x1, y1]) => {
    const bits = new Uint8Array(w * h)
    for (let y = y0; y < y1; y++) bits.fill(1, y * w + x0, y * w + x1)
    return bits
  })
  const size = (b: Bits) => b.reduce((a, v) => a + v, 0)
  return found.filter((b) => size(b) > 0.002 * w * h).sort((a, b) => size(b) - size(a)).slice(0, MAX_PEOPLE)
}

const SMALL = 160
const SAMPLES = 4

/** Whether the camera moves over the clip, from small grey frames compared with the reference frame outside `skip`. */
async function cameraMovesIn(video: string, at: number, fps: number, frames: number, skip: Bits, w: number, h: number): Promise<boolean> {
  const [sw, sh] = [SMALL, Math.max(8, Math.round((SMALL * h) / w))]
  const v = await openVideo(video, 'data')
  const c = canvasOf(sw, sh)
  const g = c.getContext('2d', { willReadFrequently: true })!
  const at2 = [at, ...Array.from({ length: SAMPLES }, (_, i) => Math.round(((i + 1) * (frames - 1)) / SAMPLES))].filter((f, i, all) => all.indexOf(f) === i)
  const out: Uint8Array[] = []
  for (const f of at2) {
    await seek(v, frameTime(f, fps))
    g.drawImage(v, 0, 0, sw, sh)
    out.push(grey(g.getImageData(0, 0, sw, sh).data))
  }
  return cameraMoves(out, resample(skip, w, h, sw, sh))
}

export interface Area {
  /** The changed region on the reference frame; absent when the edit changed nearly the whole frame (a whole-clip edit pasted whole). */
  region?: string
  footprint?: string
  front: string[]
  moving: boolean
  share: number
}

/**
 * Where an edit of the reference frame applies in the clip: the area the image editor changed (only the patches reaching into the
 * user's box or brush when there is one), the people in front of it, and whether the camera moves.
 */
export async function areaOf(video: string, frame: string, edited: string, at: number, fps: number, frames: number, size: [number, number], hint?: string): Promise<Area> {
  const [w, h] = size
  const people = peopleOn(frame, w, h).catch((): Bits[] => [])
  const [source, after, marked] = await Promise.all([pixels(frame, w, h), pixels(edited, w, h), hint ? maskBits(hint, w, h) : undefined])
  const { region, share } = changedRegion(source, after, w, h, marked)
  if (!share) return { front: [], moving: false, share }
  if (!hint && share > WHOLE) return { front: [], moving: false, share }
  const front = inFront(await people, region)
  const skip = dilate(front.reduce((acc, p) => acc.map((v, i) => v | p[i]), region.slice()), w, h, Math.round(w / 40))
  const moving = await cameraMovesIn(video, at, fps, frames, skip, w, h)
  const footprint = withFootprint(region, front, w, h)
  const [regionUrl, footprintUrl, ...frontUrls] = await Promise.all([
    uploadBits(region, w, h, 'edit-region.png'),
    uploadBits(footprint, w, h, 'edit-footprint.png'),
    ...front.map((p, i) => uploadBits(p, w, h, `edit-front-${i}.png`)),
  ])
  return { region: regionUrl, footprint: footprintUrl, front: frontUrls, moving, share }
}
