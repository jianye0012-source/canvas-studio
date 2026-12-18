import { beforeEach, describe, expect, it } from 'vitest'

import { node } from '../../__tests__/graph'
import { useReel } from '../store'
import { linkAllTo } from './SelectionFrame'

beforeEach(() => useReel.setState({ nodes: [], edges: [] }))

describe('linking a selection to a node', () => {
  it('links every selected node not yet linked and skips the target itself', () => {
    const [a, b, v] = [node('image', {}, 0), node('image', {}, 1), node('video', {}, 2)]
    useReel.setState({ nodes: [a, b, v], edges: [{ id: `e-${a.id}-${v.id}`, source: a.id, target: v.id }] })
    expect(linkAllTo([a, b, v], v.id)).toBe(1)
    expect(useReel.getState().edges.map((e) => e.source).sort()).toEqual([a.id, b.id].sort())
  })
})
