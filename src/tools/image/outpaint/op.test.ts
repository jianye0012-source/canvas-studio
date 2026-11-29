import { describe, expect, it } from 'vitest'

import { grows, pixelPads } from './op'

describe('outpaint pads', () => {
  it('turns frame fractions into pixels of the source width', () => {
    expect(pixelPads({ top: 0.25, right: 0, bottom: 0.25, left: 0.1 }, 1280)).toEqual({ top: 320, right: 0, bottom: 320, left: 128 })
  })

  it('only grows the picture when some side is padded by a whole pixel', () => {
    expect(grows(pixelPads({ top: 0, right: 0, bottom: 0, left: 0 }, 1280))).toBe(false)
    expect(grows(pixelPads({ top: 0.0001, right: 0, bottom: 0, left: 0 }, 1280))).toBe(false)
    expect(grows(pixelPads({ top: 0, right: 0.01, bottom: 0, left: 0 }, 1280))).toBe(true)
  })
})
