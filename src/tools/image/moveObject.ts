import { uploadCanvas } from '../../platform/media'

interface Rect { x: number; y: number; width: number; height: number }

export interface Moved { mask: HTMLCanvasElement; box: Rect; to: Rect }

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

export function cutout(img: CanvasImageSource, mask: HTMLCanvasElement): HTMLCanvasElement {
  const c = canvas(mask.width, mask.height)
  const g = c.getContext('2d')!
  g.drawImage(mask, 0, 0)
  g.globalCompositeOperation = 'source-in'
  g.drawImage(img, 0, 0, mask.width, mask.height)
  return c
}

export async function moveMasks(img: HTMLImageElement, moves: Moved[]) {
  const [w, h] = [img.naturalWidth, img.naturalHeight]
  // white where the objects were (the area to fill), black elsewhere
  const hole = canvas(w, h)
  const hg = hole.getContext('2d')!
  hg.fillStyle = '#000'
  hg.fillRect(0, 0, w, h)
  const shapes = canvas(w, h)
  const sg = shapes.getContext('2d')!
  moves.forEach((m) => sg.drawImage(m.mask, 0, 0))
  sg.globalCompositeOperation = 'source-in'
  sg.fillStyle = '#fff'
  sg.fillRect(0, 0, w, h)
  hg.drawImage(shapes, 0, 0)
  const layer = canvas(w, h)
  const lg = layer.getContext('2d')!
  moves.forEach(({ mask, box, to }) => lg.drawImage(cutout(img, mask), box.x, box.y, box.width, box.height, to.x, to.y, to.width, to.height))
  const [holeUrl, layerUrl] = await Promise.all([uploadCanvas(hole, 'move-hole.png'), uploadCanvas(layer, 'move-layer.png')])
  return { hole: holeUrl, layer: layerUrl }
}

