import { expect, it, vi } from 'vitest'

import { media, node } from '../__tests__/graph'
import { measured } from './sources'

const fails = vi.hoisted(() => ({ left: 1 }))

vi.mock('../platform/media', async (real) => ({
  ...(await real<object>()),
  videoDims: async () => {
    if (fails.left-- > 0) throw new Error('busy')
    return [1280, 720, 6]
  },
}))

it('reads a file again that the page failed to read, and never takes it for an empty one', async () => {
  expect(await measured(node('video', { outputs: [media('a.mp4')] }))).toMatchObject({ duration: 6 })
  fails.left = 2
  await expect(measured(node('video', { name: 'Shot', outputs: [media('b.mp4')] }))).rejects.toThrow('could not read the file of "Shot"')
})
