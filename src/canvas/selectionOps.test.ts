import { beforeEach, describe, expect, it } from 'vitest'

import { media, node } from '../__tests__/graph'
import { downloadable, generateFrom } from './selectionOps'
import { useReel } from './store'

beforeEach(() => { useReel.setState({ nodes: [], edges: [] }) })

const picked = () => [
  node('image', { name: 'fox', outputs: [media('fox.png')], prompt: 'a fox' }, 0),
  node('video', { name: 'run', outputs: [media('run.mp4')] }, 400),
  node('text', { name: 'note', text: 'snow' }, 800),
  node('image', { name: 'empty' }, 1200),
]

describe('selection operations', () => {
  it('keeps the files of pictures and clips for download', () => {
    expect(downloadable(picked())).toEqual([media('fox.png'), media('run.mp4')])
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
