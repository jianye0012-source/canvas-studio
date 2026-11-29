import { uploadFile } from '../../platform/gateway/api'
import { bakeMockup, type MockupSources, type Placement } from './mockupGl'
import { loadImage, uploadCanvas } from '../../platform/media'

/**
 * The surface a design is pressed onto. ComfyReel read depth and a background mask with local models; without them the photo
 * counts as one flat surface (mid-grey depth, everything in the mask), and the design is placed by hand.
 */
export async function findSurface(photo: string): Promise<{ depth: string; mask: string }> {
  const img = await loadImage(photo)
  const plain = (fill: string) => {
    const c = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: img.naturalHeight })
    const g = c.getContext('2d')!
    g.fillStyle = fill
    g.fillRect(0, 0, c.width, c.height)
    return c
  }
  const [depth, mask] = await Promise.all([uploadCanvas(plain('#808080'), 'depth.png'), uploadCanvas(plain('#ffffff'), 'surface-mask.png')])
  return { depth, mask }
}

export async function bakeToFile(sources: MockupSources, placement: Placement): Promise<string> {
  return uploadFile(await bakeMockup(sources, placement), 'mockup.png')
}

const CHANGED = 12

/** The area the design covers in a baked mockup: the pixels that differ from the photo, as an edit mask (transparent = change, black = keep). */
export async function designMask(photo: string, baked: string): Promise<string> {
  const [a, b] = await Promise.all([loadImage(photo), loadImage(baked)])
  const [w, h] = [b.naturalWidth, b.naturalHeight]
  const read = (img: HTMLImageElement) => {
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h })
    const g = c.getContext('2d', { willReadFrequently: true })!
    g.drawImage(img, 0, 0, w, h)
    return g.getImageData(0, 0, w, h)
  }
  const [pa, pb] = [read(a).data, read(b)]
  const out = pb.data
  for (let i = 0; i < out.length; i += 4) {
    const moved = Math.max(Math.abs(out[i] - pa[i]), Math.abs(out[i + 1] - pa[i + 1]), Math.abs(out[i + 2] - pa[i + 2])) > CHANGED
    out.set([0, 0, 0, moved ? 0 : 255], i)
  }
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h })
  c.getContext('2d')!.putImageData(pb, 0, 0)
  return uploadCanvas(c, 'mockup-mask.png')
}
