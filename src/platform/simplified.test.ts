import { describe, expect, it } from 'vitest'

import { forInterface, toSimplified } from './simplified'

describe('toSimplified', () => {
  it('writes Traditional characters in Simplified', () => {
    expect(toSimplified('藏在箱子裡的小店')).toBe('藏在箱子里的小店')
    expect(toSimplified('這個電話號碼')).toBe('这个电话号码')
  })

  it('leaves Japanese and non-Chinese interfaces alone', () => {
    expect(forInterface('學校へ行きます', 'zh')).toBe('學校へ行きます')
    expect(forInterface('這個', 'en')).toBe('這個')
    expect(forInterface('這個', 'zh')).toBe('这个')
  })
})
