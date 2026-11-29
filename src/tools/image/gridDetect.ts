import type { ReelNode } from '../../canvas/store'
import { loadImage } from '../../platform/media'

/** Presets that draw a grid, as [columns, rows]. */
const PRESET_GRIDS: Record<string, [number, number]> = {
  multi_camera_grid_9: [3, 3],
  continuous_storyboard_grid_25: [5, 5],
  story_beat_grid_4: [2, 2],
  expression_sheet: [3, 3],
  character_face_turnaround_3view: [3, 1],
}

export const presetGrid = (node: ReelNode): [number, number] | null => (node.data.op?.type === 'scene' ? PRESET_GRIDS[node.data.op.scene] ?? null : null)

const MAX = 5
const SAMPLE = 512

/** Whether each line (column or row) of a grey image is a gutter: nearly uniform and very light or very dark. */
function gutters(grey: Float32Array, w: number, h: number, vertical: boolean): boolean[] {
  const [lines, along] = vertical ? [w, h] : [h, w]
  return Array.from({ length: lines }, (_, i) => {
    let sum = 0
    let sq = 0
    for (let j = 0; j < along; j++) {
      const v = vertical ? grey[j * w + i] : grey[i * w + j]
      sum += v
      sq += v * v
    }
    const mean = sum / along
    const spread = Math.sqrt(Math.max(0, sq / along - mean * mean))
    return spread < 14 && (mean > 225 || mean < 30)
  })
}

/** The largest split (2 to 5) whose dividing lines all fall on a gutter, 1 when none does. */
function splits(gutter: boolean[]): number {
  if (gutter.filter(Boolean).length > gutter.length * 0.2) return 1
  const near = (at: number) => {
    const reach = Math.max(1, Math.round(gutter.length * 0.02))
    for (let d = -reach; d <= reach; d++) if (gutter[at + d]) return true
    return false
  }
  for (let n = MAX; n >= 2; n--) if (Array.from({ length: n - 1 }, (_, k) => near(Math.round(((k + 1) * gutter.length) / n))).every(Boolean)) return n
  return 1
}

/** Columns and rows of a picture laid out as a grid with plain gutters, from its RGBA pixels; null when no grid shows. */
export function detectGrid(rgba: Uint8ClampedArray, w: number, h: number): [number, number] | null {
  const grey = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) grey[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]
  const cols = splits(gutters(grey, w, h, true))
  const rows = splits(gutters(grey, w, h, false))
  return cols > 1 || rows > 1 ? [cols, rows] : null
}

/** The grid to split a picture into: the one its preset drew, else the one its gutters show, else 2×2. */
export async function gridFor(node: ReelNode, src: string): Promise<[number, number]> {
  const preset = presetGrid(node)
  if (preset) return preset
  try {
    const img = await loadImage(src)
    const k = Math.min(1, SAMPLE / Math.max(img.naturalWidth, img.naturalHeight))
    const [w, h] = [Math.max(1, Math.round(img.naturalWidth * k)), Math.max(1, Math.round(img.naturalHeight * k))]
    const c = document.createElement('canvas')
    Object.assign(c, { width: w, height: h })
    const g = c.getContext('2d', { willReadFrequently: true })!
    g.drawImage(img, 0, 0, w, h)
    return detectGrid(g.getImageData(0, 0, w, h).data, w, h) ?? [2, 2]
  } catch {
    return [2, 2]
  }
}
