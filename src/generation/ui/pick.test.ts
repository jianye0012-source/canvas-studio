import { beforeEach, describe, expect, it } from 'vitest'

import { media, node } from '../../__tests__/graph'
import { upstream, useReel } from '../../canvas/store'
import { addRef } from './pick'

beforeEach(() => useReel.setState({ nodes: [], edges: [] }))

describe('a reference picked from the history', () => {
  it('links the node that already shows the file instead of adding a copy', () => {
    const clip = { ...node('video', { outputs: [media('clip.mp4')] }, 0), position: { x: 0, y: 0 } }
    const edit = { ...node('video', {}, 500), position: { x: 900, y: 0 } }
    useReel.setState({ nodes: [clip, edit], edges: [] })
    addRef(edit, '/api/view?filename=clip.mp4&subfolder=comfyreel&type=output', 'video', 'clip')
    expect(useReel.getState().nodes).toHaveLength(2)
    expect(upstream(edit.id).map((n) => n.id)).toEqual([clip.id])
  })

  it('adds a node clear of the others when none shows the file', () => {
    const other = { ...node('image', {}, 0), position: { x: 300, y: 0 }, measured: { width: 350, height: 350 } }
    const target = { ...node('video', {}, 1), position: { x: 1000, y: 0 }, measured: { width: 350, height: 350 } }
    useReel.setState({ nodes: [other, target], edges: [] })
    addRef(target, media('new.png'), 'image', 'new')
    const added = useReel.getState().nodes.find((n) => n.id !== other.id && n.id !== target.id)!
    expect(added.position.y).toBeGreaterThanOrEqual(350)
    expect(upstream(target.id).map((n) => n.id)).toEqual([added.id])
  })
})
