import { derive } from '../../canvas/derive'
import { defaultSettings } from '../../generation/settings'
import { useReel, type ReelNode } from '../../canvas/store'
import { t } from '../../platform/i18n'
import { loadImage, uploadCanvas } from '../../platform/media'

export async function cropToUrl(img: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, name: string): Promise<string> {
  const c = document.createElement('canvas')
  c.width = Math.round(sw)
  c.height = Math.round(sh)
  c.getContext('2d')!.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height)
  return uploadCanvas(c, name)
}

export interface GridPart { r: number; c: number; url: string; w: number; h: number }

export async function cropGrid(src: string, xs: number[], ys: number[], cells: number[]): Promise<{ size: [number, number]; parts: GridPart[] }> {
  const img = await loadImage(src)
  const [iw, ih] = [img.naturalWidth, img.naturalHeight]
  const cols = xs.length - 1
  const parts = []
  for (const i of cells) {
    const [r, c] = [Math.floor(i / cols), i % cols]
    const [x, y] = [Math.round(xs[c] * iw), Math.round(ys[r] * ih)]
    const [w, h] = [Math.max(1, Math.round(xs[c + 1] * iw) - x), Math.max(1, Math.round(ys[r + 1] * ih) - y)]
    parts.push({ r, c, w, h, url: await cropToUrl(img, x, y, w, h, `grid-${r}-${c}.png`) })
  }
  return { size: [iw, ih], parts }
}

export async function rotateImage(source: ReelNode, src: string, angle: number, flipX: boolean, flipY: boolean) {
  const img = await loadImage(src)
  const [w, h] = [img.naturalWidth, img.naturalHeight]
  const rad = (angle * Math.PI) / 180
  const c = document.createElement('canvas')
  c.width = Math.round(Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad)))
  c.height = Math.round(Math.abs(w * Math.sin(rad)) + Math.abs(h * Math.cos(rad)))
  const g = c.getContext('2d')!
  g.translate(c.width / 2, c.height / 2)
  g.rotate(rad)
  g.scale(flipX ? -1 : 1, flipY ? -1 : 1)
  g.drawImage(img, -w / 2, -h / 2)
  const url = await uploadCanvas(c, 'rotate.png')
  derive(source, 'image', { outputs: [url], aspect: c.width / c.height, name: t('tb.rotate.title') }, false)
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)

/** A crop's own aspect ratio as "w:h", reduced (1024×768 -> "4:3"). */
export const ratioText = (w: number, h: number) => `${w / gcd(w, h)}:${h / gcd(w, h)}`

export async function cropBox(source: ReelNode, src: string, box: { x: number; y: number; w: number; h: number }, focus: boolean) {
  const img = await loadImage(src)
  const [w, h] = [img.naturalWidth, img.naturalHeight]
  const url = await cropToUrl(img, box.x * w, box.y * h, box.w * w, box.h * h, 'crop.png')
  const id = derive(source, 'image', { outputs: [url], aspect: (box.w * w) / (box.h * h), name: t('tools.crop') }, false)
  if (!focus) return
  const [cw, ch] = [Math.round(box.w * w), Math.round(box.h * h)]
  const settings = { ...defaultSettings('image'), ratio: ratioText(cw, ch) }
  derive(useReel.getState().nodes.find((n) => n.id === id)!, 'image', { op: { type: 'scene', scene: 'focus_detail' }, name: t('crop.focus'), aspect: cw / ch, settings }, false)
}
