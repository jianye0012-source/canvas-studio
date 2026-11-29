import { describe, expect, it } from 'vitest'

import { fitArea, snap } from './snap'

describe('snap', () => {
  it.each([
    [7, 2, 8],
    [5, 2, 6],
    [1023, 16, 1024],
    [1000, 16, 1008],
    [0.4, 2, 2],
    [3, 8, 8],
  ])('snap(%d, %d) = %d', (v, step, out) => {
    expect(snap(v, step)).toBe(out)
  })

  it('keeps the floor it is given', () => {
    expect(snap(100, 16, 256)).toBe(256)
    expect(snap(400, 16, 256)).toBe(400)
  })

  it('fits an aspect into an area on a grid', () => {
    expect(fitArea(16 / 9, 960 * 544, 32)).toEqual([960, 544])
    expect(fitArea(1, 10, 32)).toEqual([32, 32])
    expect(fitArea(1, 1024 * 1024, 16)).toEqual([1024, 1024])
    expect(fitArea(9 / 16, 1344 * 768, 32)).toEqual([768, 1344])
  })
})
