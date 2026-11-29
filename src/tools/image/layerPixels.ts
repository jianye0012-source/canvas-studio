import { loadImage, uploadCanvas } from '../../platform/media'

/** Canvas work of the layer split: reading pictures as RGBA and uploading masks and cropped layers. */

export interface Picture { data: Uint8ClampedArray; w: number; h: number }

function canvasOf(data: Uint8ClampedArray, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  Object.assign(c, { width: w, height: h })
  const g = c.getContext('2d')!
  const img = g.createImageData(w, h)
  img.data.set(data)
  g.putImageData(img, 0, 0)
  return c
}

/** The pictures as RGBA, all at the first one's size (or `size`); also returns each one's own size. */
export async function readPictures(srcs: string[], size?: [number, number]): Promise<{ pictures: Picture[]; natural: [number, number][] }> {
  const imgs = await Promise.all(srcs.map(loadImage))
  const [w, h] = size ?? [imgs[0].naturalWidth, imgs[0].naturalHeight]
  const pictures = imgs.map((img) => {
    const c = document.createElement('canvas')
    Object.assign(c, { width: w, height: h })
    const g = c.getContext('2d', { willReadFrequently: true })!
    g.drawImage(img, 0, 0, w, h)
    return { data: g.getImageData(0, 0, w, h).data, w, h }
  })
  return { pictures, natural: imgs.map((img) => [img.naturalWidth, img.naturalHeight]) }
}

const GROWN = 16
const SHRUNK = 255 - GROWN

/** `from` drawn at `sw`×`sh` through a blur of `px`, cut back to opaque / transparent: above `GROWN` grows the shape by about 1.5 `px`, above `SHRUNK` shrinks it as much. */
function spread(from: HTMLCanvasElement, sw: number, sh: number, px: number, above: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  Object.assign(c, { width: sw, height: sh })
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.filter = `blur(${px}px)`
  g.drawImage(from, 0, 0, sw, sh)
  const out = g.getImageData(0, 0, sw, sh)
  for (let i = 0; i < out.data.length; i += 4) out.data.set([0, 0, 0, out.data[i + 3] > above ? 255 : 0], i)
  g.putImageData(out, 0, 0)
  return c
}

/** Uploads an erase mask at `size` from the opaque pixels of `mask`: gaps narrower than about 3 `close` pixels of the upload are filled
 * (the spaces in and between letters, the hole of a handle), so the mask is one plain shape, then it is grown by `grow` pixels of the
 * mask's own size. LoadImageMask reads alpha inverted, so the area to erase is transparent and the rest opaque. */
export async function uploadMask({ data, w, h }: Picture, [sw, sh]: [number, number], grow: number, close = 0): Promise<string> {
  let shape = canvasOf(data, w, h)
  if (close > 0) {
    const closed = spread(spread(shape, sw, sh, close, GROWN), sw, sh, close, SHRUNK)
    // shrinking rounds the corners off: the shape itself stays whole
    closed.getContext('2d')!.drawImage(shape, 0, 0, sw, sh)
    shape = closed
  }
  const c = spread(shape, sw, sh, grow * (sw / w), GROWN)
  const g = c.getContext('2d', { willReadFrequently: true })!
  const out = g.getImageData(0, 0, sw, sh)
  for (let i = 3; i < out.data.length; i += 4) out.data[i] = 255 - out.data[i]
  g.putImageData(out, 0, 0)
  return uploadCanvas(c, 'layers-mask.png')
}

/** Uploads the box [left, top, right, bottom] of a picture as a PNG, scaled by `k`. */
export async function uploadCrop({ data, w, h }: Picture, [l, t, r, b]: [number, number, number, number], k: number): Promise<{ src: string; aspect: number }> {
  const c = document.createElement('canvas')
  Object.assign(c, { width: Math.max(1, Math.round((r - l + 1) * k)), height: Math.max(1, Math.round((b - t + 1) * k)) })
  const g = c.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(canvasOf(data, w, h), l, t, r - l + 1, b - t + 1, 0, 0, c.width, c.height)
  return { src: await uploadCanvas(c, 'layer.png'), aspect: c.width / c.height }
}
