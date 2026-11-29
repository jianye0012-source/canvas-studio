import { describe, expect, it } from 'vitest'

import { reading } from './markPreview'
import type { SubjectMark } from './SubjectMarks'

const mark = (extra: Partial<SubjectMark>): SubjectMark => ({ id: 'm', points: [[0.5, 0.5]], strokes: [], text: '', image: '', ...extra })

describe('subject modify waits for the instruction', () => {
  it('counts a mark as reading until its part is decided for the text it has now', () => {
    expect(reading(mark({ text: '把外套换成红色', preview: { state: 'ready', scope: [0, 0, 1, 1] } }))).toBe(true)
    expect(reading(mark({ text: '把外套换成红色', preview: { state: 'busy', nounFrom: '把外套换成红色' } }))).toBe(true)
    expect(reading(mark({ text: '把外套换成红色', preview: { state: 'ready', nounFrom: '把外套换成红色', noun: 'jacket' } }))).toBe(false)
    expect(reading(mark({ text: '把外套换成蓝色', preview: { state: 'ready', nounFrom: '把外套换成红色', noun: 'jacket' } }))).toBe(true)
    expect(reading(mark({ text: '换成红色', preview: { state: 'ready', nounFrom: '换成红色', whole: 'noAgent' } }))).toBe(false)
  })

  it('does not wait on a mark without text or whose selection failed', () => {
    expect(reading(mark({ preview: { state: 'ready' } }))).toBe(false)
    expect(reading(mark({ text: 'x', preview: { state: 'failed' } }))).toBe(false)
  })
})
