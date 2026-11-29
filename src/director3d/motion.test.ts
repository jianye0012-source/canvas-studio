import { describe, expect, it } from 'vitest'

import { MotionDriver, motionLength } from './motion'

describe('motion library', () => {
  it('loads without the library files and gives library motions a default length', async () => {
    await expect(new MotionDriver().load()).resolves.toBeUndefined()
    expect(await motionLength({ id: 'm', motion: 'walk', start: 0, end: 1 })).toBe(1)
  })
})
