import { describe, expect, it } from 'vitest'

import { plainText } from './plainText'

describe('plainText', () => {
  it('drops Markdown markers and keeps the words and line breaks', () => {
    expect(plainText('# 橘猫与书店\n\n**清晨**的老街，*薄雾*里。\n- 橘猫\n- [书店](http://x)\n> 安静\n---\n1. 第一镜')).toBe(
      '橘猫与书店\n\n清晨的老街，薄雾里。\n橘猫\n书店\n安静\n1. 第一镜',
    )
  })

  it('leaves plain text and inline symbols alone', () => {
    expect(plainText('a fox_tail at 3*4 = 12, rated #1')).toBe('a fox_tail at 3*4 = 12, rated #1')
  })
})
