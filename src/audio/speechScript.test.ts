import { expect, it } from 'vitest'

import { isDirection } from './speechScript'

it('tells directions for a voice from plain lines', () => {
  expect(isDirection('好，好的，老板，我马上做。')).toBe(false)
  expect(isDirection('参考这段的声线，男声，三十出头，嗓子偏薄，不浑厚，胸腔共鸣少，有一点哑。深夜，一个连续加班很久的年轻男人接起老板的电话。台词：好，好的，老板，我马上做。')).toBe(true)
  expect(isDirection('A long plain narration without any direction words, just a sentence that keeps going on and on for a while.')).toBe(false)
})
