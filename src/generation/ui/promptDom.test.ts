import { describe, expect, it } from 'vitest'

import { liveMarks } from '../marks'
import { readPrompt, renderPrompt } from './promptDom'

describe('mark tokens', () => {
  it('show as chips and read back as their token', () => {
    const el = document.createElement('div')
    renderPrompt(el, 'move [标记1] left and [Mark 2] up', { mentions: [], cameras: [], muted: false })
    const chips = el.querySelectorAll('.cr-pchip-mark')
    expect(chips).toHaveLength(2)
    expect(readPrompt(el)).toBe('move [标记1] left and [Mark 2] up')
  })

  it('count only the marks whose token is left in the prompt', () => {
    expect([...liveMarks('[标记1] and [标记3]')]).toEqual([1, 3])
  })
})
