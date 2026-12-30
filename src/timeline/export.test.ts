import { describe, expect, it } from 'vitest'

import { node } from '../__tests__/graph'
import { editData, type NodeOf } from '../canvas/store'
import { exportHeight, outputSize, shownHeight } from './export'
import { emptyTimeline, syncSources } from './model'

const cutOf = (...sizes: [number, number][]) =>
  syncSources(emptyTimeline(), sizes.map(([width, height], i) => ({ id: `v${i}`, kind: 'video', duration: 5, width, height })))

describe('the exported size', () => {
  it('is that of the clips in a new smart edit', () => {
    const short = exportHeight(node('video', editData()) as NodeOf<'video'>)
    expect(outputSize(cutOf([1920, 1080], [1920, 1080]), short)).toEqual([1920, 1080])
    expect(outputSize(cutOf([1280, 720]), short)).toEqual([1280, 720])
    expect(outputSize(cutOf([1080, 1920]), short)).toEqual([1080, 1920])
  })

  it('leaves out the lines an encoder adds to a 1080 line clip', () => {
    expect(outputSize(cutOf([1920, 1080], [1920, 1088]), 1080)).toEqual([1920, 1080])
    expect(outputSize(cutOf([1920, 1080], [1920, 1088]), 720)).toEqual([1280, 720])
    expect(outputSize(cutOf([1088, 1920]), 1080)).toEqual([1080, 1920])
  })

  it('takes the shape of the widest clip', () => {
    expect(outputSize(cutOf([1080, 1920], [1280, 720]), 1080)).toEqual([1280, 720])
  })
})

describe('shownHeight', () => {
  it('follows the largest allowed height until the user picks one', () => {
    expect(shownHeight([480, 720, 1080], null)).toBe(1080)
    expect(shownHeight([480], null)).toBe(480)
  })

  it('drops a pick that the loaded clips no longer allow', () => {
    expect(shownHeight([480, 720], 720)).toBe(720)
    expect(shownHeight([480], 1080)).toBe(480)
  })
})
