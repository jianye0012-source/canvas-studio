import { beforeEach, describe, expect, it, vi } from 'vitest'

const saved = vi.hoisted(() => ({ list: [] as unknown[] }))
vi.mock('../platform/gateway/userStore', () => ({
  listItems: async () => saved.list,
  syncItems: async (_: string, __: unknown, after: unknown[]) => { saved.list = after },
}))
vi.mock('../tools/video/frames', () => ({ grabFrame: async (src: string) => ({ url: `${src}.png`, aspect: 1 }) }))

import { media, node } from '../__tests__/graph'
import { downloadable, generateFrom, savable, saveToLibrary } from './selectionOps'
import { useReel } from './store'

beforeEach(() => { useReel.setState({ nodes: [], edges: [] }); saved.list = [] })

const picked = () => [
  node('image', { name: 'fox', outputs: [media('fox.png')], prompt: 'a fox' }, 0),
  node('video', { name: 'run', outputs: [media('run.mp4')] }, 400),
  node('text', { name: 'note', text: 'snow' }, 800),
  node('image', { name: 'empty' }, 1200),
]

describe('selection operations', () => {
  it('keeps pictures and clips for the library and files for download', () => {
    const list = picked()
    expect(savable(list).map((n) => n.data.name)).toEqual(['fox', 'run'])
    expect(downloadable(list)).toEqual([media('fox.png'), media('run.mp4')])
  })

  it('saves pictures and clips to the library in one write', async () => {
    expect(await saveToLibrary(picked())).toBe(2)
    expect(saved.list).toMatchObject([
      { name: 'fox', kind: 'none', image: media('fox.png'), description: 'a fox' },
      { name: 'run', kind: 'none', image: `${media('run.mp4')}.png`, video: media('run.mp4') },
    ])
  })

  it('starts a new generator wired to the selection', () => {
    const list = picked()
    useReel.setState({ nodes: list, edges: [] })
    const id = generateFrom('video', list)
    const target = useReel.getState().nodes.find((n) => n.id === id)!
    expect(target.type).toBe('video')
    expect(target.position.x).toBeGreaterThan(300)
    expect(useReel.getState().edges.filter((e) => e.target === id).map((e) => e.source)).toEqual([list[0].id, list[1].id, list[2].id, list[3].id])
  })
})
