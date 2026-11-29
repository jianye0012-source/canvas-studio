import { interrupt, queuePrompt, waitForFiles } from '../platform/gateway/queue'
import { shortId } from '../platform/id'
import { loadImage, uploadCanvas } from '../platform/media'
import { openingOf, updateVersion, type OpeningLayer, type OpeningVersion } from './store'
import { layersGraph } from '../tools/image/layersGraph'
import { tasksOf } from '../generation/ops'

const LAYERS = 3
const watching = new Set<string>()

async function boxOf(url: string): Promise<OpeningLayer['box']> {
  const img = await loadImage(url)
  const k = Math.min(1, 256 / Math.max(img.naturalWidth, img.naturalHeight))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(img.naturalWidth * k))
  c.height = Math.max(1, Math.round(img.naturalHeight * k))
  const ctx = c.getContext('2d')!
  ctx.drawImage(img, 0, 0, c.width, c.height)
  const { data } = ctx.getImageData(0, 0, c.width, c.height)
  let [x0, y0, x1, y1] = [c.width, c.height, -1, -1]
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    if (data[(y * c.width + x) * 4 + 3] < 16) continue
    x0 = Math.min(x0, x)
    y0 = Math.min(y0, y)
    x1 = Math.max(x1, x)
    y1 = Math.max(y1, y)
  }
  return x1 < 0 ? [0, 0, 1, 1] : [x0 / c.width, y0 / c.height, (x1 + 1) / c.width, (y1 + 1) / c.height]
}

const splitting = (nodeId: string, id: string) => openingOf(nodeId).versions.some((v) => v.id === id && v.split?.status === 'loading')

async function follow(nodeId: string, id: string, job: string, result: string) {
  if (watching.has(id)) return
  watching.add(id)
  try {
    const files = await waitForFiles(job, result, () => splitting(nodeId, id))
    const layers = await Promise.all(files.map(async (url, z) => ({
      id: shortId(),
      url,
      box: z ? await boxOf(url) : [0, 0, 1, 1] as OpeningLayer['box'],
      dx: 0,
      dy: 0,
      scale: 1,
      rotation: 0,
      flipX: false,
      flipY: false,
      z,
    })))
    updateVersion(nodeId, id, { split: undefined, scene: { layers, dirty: false } })
  } catch (e) {
    if (splitting(nodeId, id)) updateVersion(nodeId, id, { split: { status: 'failed', error: e instanceof Error ? e.message : String(e) } })
  } finally {
    watching.delete(id)
  }
}

export async function startSplit(nodeId: string, v: OpeningVersion) {
  updateVersion(nodeId, v.id, { split: { status: 'loading' } })
  try {
    const built = await layersGraph(v.url, LAYERS, '')
    const result = ''
    const job = await queuePrompt(tasksOf(built)[0])
    updateVersion(nodeId, v.id, { split: { status: 'loading', job, result } })
    await follow(nodeId, v.id, job, result)
  } catch (e) {
    updateVersion(nodeId, v.id, { split: { status: 'failed', error: e instanceof Error ? e.message : String(e) } })
  }
}

export function resumeSplits(nodeId: string) {
  for (const v of openingOf(nodeId).versions) if (v.split?.status === 'loading' && v.split.job && v.split.result) void follow(nodeId, v.id, v.split.job, v.split.result)
}

export async function cancelSplit(nodeId: string, v: OpeningVersion) {
  const job = v.split?.job
  updateVersion(nodeId, v.id, { split: undefined })
  if (job) await interrupt(job)
}

export const bottomOf = (layers: OpeningLayer[]) => layers.reduce((a, b) => (b.z < a.z ? b : a)).id

export async function mergeOpeningLayers(base: string, layers: OpeningLayer[]): Promise<string> {
  const ref = await loadImage(base)
  const c = document.createElement('canvas')
  c.width = ref.naturalWidth
  c.height = ref.naturalHeight
  const ctx = c.getContext('2d')!
  for (const l of [...layers].sort((a, b) => a.z - b.z)) {
    const img = await loadImage(l.url)
    const [x0, y0, x1, y1] = l.box
    const [sw, sh] = [(x1 - x0) * img.naturalWidth, (y1 - y0) * img.naturalHeight]
    const [w, h] = [(x1 - x0) * c.width, (y1 - y0) * c.height]
    ctx.save()
    ctx.translate(((x0 + x1) / 2 + l.dx) * c.width, ((y0 + y1) / 2 + l.dy) * c.height)
    ctx.rotate((l.rotation * Math.PI) / 180)
    ctx.scale(l.scale * (l.flipX ? -1 : 1), l.scale * (l.flipY ? -1 : 1))
    ctx.drawImage(img, x0 * img.naturalWidth, y0 * img.naturalHeight, sw, sh, -w / 2, -h / 2, w, h)
    ctx.restore()
  }
  return uploadCanvas(c, 'opening-layers.png')
}
