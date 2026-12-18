import { describe, expect, it } from 'vitest'

import { soundtrackIndex } from './soundtrack'

describe('soundtrackIndex', () => {
  it.each<[string, string[], number]>([
    ['女孩根据音频 @音频1 对口型唱歌，神态自然', ['音频1'], 0],
    ['女主角色参考 @图1 （音色参考 @音频1 ）。', ['音频1'], -1],
    ['@音频1 为男主音色锁定。画面是清晨的街道，行人稀少，路灯刚刚熄灭，远处有鸟叫声。全片的背景音乐用 @音频2', ['音频1', '音频2'], 1],
    ['@音频1 是本段的节奏基准', ['音频1'], 0],
    ['女孩对口型唱歌', ['音频1'], 0],
    ['a quiet street at night', ['音频1'], -1],
    ['sing along', [], -1],
    ['a girl closing the window, @Audio 1', ['Audio 1'], -1],
    ['a man using a slip of paper as a clip, @Audio 1', ['Audio 1'], -1],
    ['the singer sings to @Audio 1', ['Audio 1'], 0],
    ['her lips follow @Audio 1', ['Audio 1'], 0],
    ['lip-syncing to @Audio 1', ['Audio 1'], 0],
    ['@Audio 1 is the soundtrack', ['Audio 1'], 0],
    ['she sings, @Audio 1 is her voice', ['Audio 1'], -1],
    ['a sales invoice on the desk, she sings @Audio 1', ['Audio 1'], 0],
    ['the girl lip syncs', ['Audio 1'], 0],
    ['a clip of a slipper', ['Audio 1'], -1],
  ])('%s', (prompt, names, expected) => {
    expect(soundtrackIndex(prompt, names)).toBe(expected)
  })
})
