import { currentOutput, type ReelNode } from '../../canvas/store'
import { loadImage, openVideo, seek } from '../../platform/media'
import { nodeOf, type Args } from '../command'

const VIEW_MAX_PX = 768

async function frameOf(src: string, video: boolean): Promise<[CanvasImageSource, number, number]> {
  if (!video) {
    const img = await loadImage(src)
    return [img, img.naturalWidth, img.naturalHeight]
  }
  const v = await openVideo(src, 'data')
  await seek(v, Math.min(0.1, v.duration || 0))
  return [v, v.videoWidth, v.videoHeight]
}

async function grabFrame(src: string, video: boolean, maxPx: number): Promise<string> {
  const [el, w, h] = await frameOf(src, video)
  const k = Math.min(1, maxPx / Math.max(w, h))
  const c = document.createElement('canvas')
  c.width = Math.round(w * k)
  c.height = Math.round(h * k)
  c.getContext('2d')!.drawImage(el, 0, 0, c.width, c.height)
  return c.toDataURL('image/png').split(',')[1]
}

export default async (args: Args) => {
  const maxPx = Math.min(2048, Number(args.max_px) || VIEW_MAX_PX)
  const nodes = (args.ids ?? []).map(nodeOf).filter((n: ReelNode) => currentOutput(n) && (n.type === 'image' || n.type === 'video'))
  if (!nodes.length) throw new Error('none of these nodes has an image or video output yet')
  return {
    nodes: nodes.map((n: ReelNode) => ({ id: n.id, url: currentOutput(n) })),
    pngs: await Promise.all(nodes.map((n: ReelNode) => grabFrame(currentOutput(n)!, n.type === 'video', maxPx))),
  }
}
