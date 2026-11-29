import { describe, expect, it } from 'vitest'

import { boundsOf, keepLayers, measure, unionOf } from './layerFilter'

const [W, H] = [20, 10]

/** A picture: grey background, a red cup at x 4-7 and blue text at x 12-17. */
function source(): Uint8ClampedArray {
  const d = new Uint8ClampedArray(W * H * 4)
  for (let p = 0; p < W * H; p++) {
    const x = p % W
    d.set(x >= 4 && x <= 7 ? [200, 30, 30, 255] : x >= 12 && x <= 17 ? [20, 40, 220, 255] : [128, 128, 128, 255], p * 4)
  }
  return d
}

/** A layer showing the source only where `inside` holds, transparent elsewhere; `paint` replaces its colour. */
function layer(inside: (x: number, y: number) => boolean, paint?: [number, number, number]): Uint8ClampedArray {
  const s = source()
  const d = new Uint8ClampedArray(s.length)
  for (let p = 0; p < W * H; p++) {
    if (!inside(p % W, Math.floor(p / W))) continue
    d.set(paint ? [...paint, 255] : s.subarray(p * 4, p * 4 + 4), p * 4)
  }
  return d
}

const cup = () => layer((x) => x >= 4 && x <= 7)
const text = () => layer((x) => x >= 12 && x <= 17)

describe('layer filter', () => {
  it('keeps layers taken from the picture, in order', () => {
    expect(keepLayers([cup(), text()], source())).toEqual([0, 1])
  })

  it('drops the full-frame background, empty layers and layers unlike the picture', () => {
    const background = layer(() => true)
    const smoke = layer((x, y) => x < 10 && y < 8, [10, 20, 90])
    const empty = layer(() => false)
    expect(keepLayers([smoke, background, cup(), empty], source())).toEqual([2])
    expect(measure(smoke, source()).diff).toBeGreaterThan(60)
  })

  it('drops a duplicate of a kept layer', () => {
    const nearCup = layer((x, y) => x >= 4 && x <= 7 && !(x === 4 && y === 0))
    expect(keepLayers([cup(), nearCup, text()], source())).toEqual([0, 2])
  })

  it('finds the box of the visible pixels and the union of the kept layers', () => {
    expect(boundsOf(cup(), W, H)).toEqual([4, 0, 7, 9])
    expect(boundsOf(layer(() => false), W, H)).toBeNull()
    const union = unionOf([cup(), text()], W * H * 4)
    expect(union[(5 * W + 5) * 4 + 3]).toBe(255)
    expect(union[(5 * W + 10) * 4 + 3]).toBe(0)
  })
})
