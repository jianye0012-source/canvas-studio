/** Picks the usable layers of a Qwen Image Layered result by comparing each with the source picture (all RGBA at one size). */

const OPAQUE = 128
const SOLID = 200
const VISIBLE = 8

/** Layers covering more of the frame are the full background (or noise); less is an empty layer. */
const MAX_COVER = 0.9
const MIN_COVER = 0.002
/** Mean colour difference (0-255) from the source over a layer's solid pixels above which the layer is not taken from the picture. */
const MAX_DIFF = 60
/** Layers sharing this much of their area with a kept one are duplicates. */
const MAX_OVERLAP = 0.9

export interface Measured { cover: number; diff: number }

export function measure(data: Uint8ClampedArray, source: Uint8ClampedArray): Measured {
  let covered = 0
  let solid = 0
  let diff = 0
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > OPAQUE) covered++
    if (data[i + 3] <= SOLID) continue
    solid++
    diff += (Math.abs(data[i] - source[i]) + Math.abs(data[i + 1] - source[i + 1]) + Math.abs(data[i + 2] - source[i + 2])) / 3
  }
  return { cover: data.length ? covered / (data.length / 4) : 0, diff: solid ? diff / solid : Infinity }
}

function overlap(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  let both = 0
  let either = 0
  for (let i = 3; i < a.length; i += 4) {
    const [x, y] = [a[i] > OPAQUE, b[i] > OPAQUE]
    if (x && y) both++
    if (x || y) either++
  }
  return either ? both / either : 0
}

/** The indexes of the layers to keep, in their original order: no full-frame or empty layers, none unlike the source, no duplicates. */
export function keepLayers(layers: Uint8ClampedArray[], source: Uint8ClampedArray): number[] {
  const sizes = layers.map((l) => measure(l, source))
  const kept: number[] = []
  for (const i of layers.map((_, i) => i).sort((a, b) => sizes[b].cover - sizes[a].cover)) {
    const { cover, diff } = sizes[i]
    if (cover > MAX_COVER || cover < MIN_COVER || diff > MAX_DIFF) continue
    if (kept.some((k) => overlap(layers[i], layers[k]) > MAX_OVERLAP)) continue
    kept.push(i)
  }
  return kept.sort((a, b) => a - b)
}

/** The box [left, top, right, bottom] (inclusive) of a layer's visible pixels, or null when it has none. */
export function boundsOf(data: Uint8ClampedArray, w: number, h: number): [number, number, number, number] | null {
  let [l, t, r, b] = [w, h, -1, -1]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (data[(y * w + x) * 4 + 3] <= VISIBLE) continue
    l = Math.min(l, x)
    r = Math.max(r, x)
    t = Math.min(t, y)
    b = Math.max(b, y)
  }
  return r < 0 ? null : [l, t, r, b]
}

/** An RGBA mask, opaque white wherever any of the layers shows. */
export function unionOf(layers: Uint8ClampedArray[], length: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(length)
  for (let i = 0; i < length; i += 4) {
    if (!layers.some((l) => l[i + 3] > VISIBLE)) continue
    out.fill(255, i, i + 4)
  }
  return out
}
