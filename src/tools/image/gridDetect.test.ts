import { describe, expect, it } from 'vitest'

import { node } from '../../__tests__/graph'
import { detectGrid, presetGrid } from './gridDetect'

/** A picture of cols × rows noisy panels split by white gutters. */
function picture(w: number, h: number, cols: number, rows: number, gutter = 4): Uint8ClampedArray {
  const px = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const onLine = [...Array(cols - 1).keys()].some((k) => Math.abs(x - ((k + 1) * w) / cols) < gutter / 2)
        || [...Array(rows - 1).keys()].some((k) => Math.abs(y - ((k + 1) * h) / rows) < gutter / 2)
      const v = onLine ? 255 : (x * 37 + y * 91) % 200
      px.set([v, (v * 3) % 256, (v * 7) % 256, 255], (y * w + x) * 4)
    }
  }
  return px
}

describe('grid detection', () => {
  it.each([[2, 2], [3, 3], [5, 5], [3, 1], [4, 4]])('finds a %i × %i grid from its gutters', (cols, rows) => {
    expect(detectGrid(picture(400, 240, cols, rows), 400, 240)).toEqual([cols, rows])
  })

  it('finds nothing in a picture without gutters, or in a mostly blank one', () => {
    expect(detectGrid(picture(300, 200, 1, 1), 300, 200)).toBeNull()
    expect(detectGrid(new Uint8ClampedArray(100 * 80 * 4).fill(255), 100, 80)).toBeNull()
  })

  it('takes the grid a preset drew', () => {
    expect(presetGrid(node('image', { op: { type: 'scene', scene: 'multi_camera_grid_9' } }))).toEqual([3, 3])
    expect(presetGrid(node('image', { op: { type: 'scene', scene: 'continuous_storyboard_grid_25' } }))).toEqual([5, 5])
    expect(presetGrid(node('image', { op: { type: 'scene', scene: 'story_beat_grid_4' } }))).toEqual([2, 2])
    expect(presetGrid(node('image', {}))).toBeNull()
  })
})

describe('crop ratio', () => {
  it('reduces a crop to its own ratio', async () => {
    const { ratioText } = await import('./transform')
    expect(ratioText(1024, 768)).toBe('4:3')
    expect(ratioText(1360, 768)).toBe('85:48')
  })
})
