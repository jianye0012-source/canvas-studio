import { detectBoxes } from '../../platform/vision'

export interface Person { x: number; y: number; w: number; h: number }

const SCAN = 256

/** The box of the white pixels of a mask picture, as shares of its size. */
export function bounds(img: HTMLImageElement): Person | null {
  const c = document.createElement('canvas')
  c.width = c.height = SCAN
  const g = c.getContext('2d')!
  g.drawImage(img, 0, 0, SCAN, SCAN)
  const { data } = g.getImageData(0, 0, SCAN, SCAN)
  let [x0, y0, x1, y1] = [SCAN, SCAN, -1, -1]
  for (let y = 0; y < SCAN; y++) {
    for (let x = 0; x < SCAN; x++) {
      if (data[(y * SCAN + x) * 4] < 128) continue
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
    }
  }
  return x1 < 0 ? null : { x: x0 / SCAN, y: y0 / SCAN, w: (x1 - x0 + 1) / SCAN, h: (y1 - y0 + 1) / SCAN }
}

/** Face boxes [x0, y0, x1, y1] in pixels, left to right, found by the vision model. */
export async function findFaces(image: string, w: number, h: number): Promise<number[][]> {
  const boxes = await detectBoxes(image, 'human face', w, h)
  return boxes.filter(([x0, y0, x1, y1]) => (x1 - x0) * (y1 - y0) > 0.0005 * w * h).sort((a, b) => a[0] - b[0])
}
