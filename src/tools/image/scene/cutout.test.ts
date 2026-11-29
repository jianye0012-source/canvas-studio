import { describe, expect, it } from 'vitest'

import { clearShare, CUTOUT_SHARE } from './cutout'

const pixels = (alphas: number[]) => new Uint8ClampedArray(alphas.flatMap((a) => [10, 20, 30, a]))

describe('cut-out detection', () => {
  it('measures the share of empty pixels', () => {
    expect(clearShare(pixels([0, 0, 255, 255]))).toBe(0.5)
    expect(clearShare(pixels([255, 255, 255, 8]))).toBe(0.25)
    expect(clearShare(new Uint8ClampedArray())).toBe(0)
  })

  it('treats a subject on nothing as a cut-out and blank corners as gaps to fill', () => {
    const kettle = pixels([...Array<number>(70).fill(0), ...Array<number>(30).fill(255)])
    const corners = pixels([...Array<number>(12).fill(0), ...Array<number>(88).fill(255)])
    expect(clearShare(kettle)).toBeGreaterThan(CUTOUT_SHARE)
    expect(clearShare(corners)).toBeLessThan(CUTOUT_SHARE)
  })
})
