import { describe, expect, it } from 'vitest'

import { finalSize } from './index'

describe('final cut size', () => {
  it('keeps the frame of a draft that is already as large as the picked resolution', () => {
    expect(finalSize([1344, 768], '720p')).toEqual([1344, 768])
    expect(finalSize([1344, 768], '1080p')).toBeUndefined()
    expect(finalSize([864, 480], '720p')).toBeUndefined()
  })
})
