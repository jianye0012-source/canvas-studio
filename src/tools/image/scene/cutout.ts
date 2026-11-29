import { loadImage } from '../../../platform/media'

/** Above this share of transparent pixels a picture is a cut-out: scene completion gives it a studio backdrop instead of extending it. */
export const CUTOUT_SHARE = 0.4

const SAMPLE = 256
const CLEAR = 16

/** The share of pixels of RGBA data that are (nearly) fully transparent. */
export function clearShare(rgba: Uint8ClampedArray): number {
  let clear = 0
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < CLEAR) clear++
  return rgba.length ? clear / (rgba.length / 4) : 0
}

/** Whether most of the picture is empty, read from a small copy of it; a picture that cannot be read counts as not a cut-out. */
export async function isCutout(src: string): Promise<boolean> {
  try {
    const img = await loadImage(src)
    const k = Math.min(1, SAMPLE / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    Object.assign(c, { width: Math.max(1, Math.round(img.naturalWidth * k)), height: Math.max(1, Math.round(img.naturalHeight * k)) })
    const g = c.getContext('2d', { willReadFrequently: true })!
    g.drawImage(img, 0, 0, c.width, c.height)
    return clearShare(g.getImageData(0, 0, c.width, c.height).data) > CUTOUT_SHARE
  } catch {
    return false
  }
}
