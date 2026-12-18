import { describe, expect, it } from 'vitest'

import { fitRect } from './layout'
import { ratioSize } from './outSize'
import { cutSize, paramsOf } from './aiModes'
import { AUTO_RATIO } from '../generation/models'
import type { EditNode } from '../canvas/store'

describe('the cut aspect', () => {
  it('sizes the picture to the chosen aspect from the clips short side, capped at the resolution', () => {
    expect(ratioSize('9:16', [1280, 720], 1080)).toEqual([720, 1280])
    expect(ratioSize('1:1', [1920, 1080], 720)).toEqual([720, 720])
    expect(ratioSize('16:9', [1280, 720], 1080)).toEqual([1280, 720])
    expect(ratioSize('free', [1280, 720], 1080)).toBeNull()
    expect(cutSize({ mode: 'free', ratio: '9:16', duration: 0, resolution: '1080P' }, [[1280, 720]])).toEqual([720, 1280])
  })

  it('keeps the clips shape until an aspect is chosen, as the export does', () => {
    const p = paramsOf({ data: {} } as EditNode)
    expect(p.ratio).toBe(AUTO_RATIO)
    expect(cutSize({ ...p, resolution: '720P' }, [[720, 1280], [640, 360]])).toEqual([720, 1280])
  })

  it('fills the frame cropped around the centre by default, or fits it whole', () => {
    expect(fitRect(1280, 720, 720, 1280, true)).toEqual({ left: -778, top: 0, width: 2276, height: 1280 })
    expect(fitRect(1280, 720, 720, 1280)).toEqual({ left: 0, top: 438, width: 720, height: 405 })
  })
})
