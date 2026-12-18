import { beforeEach, describe, expect, it } from 'vitest'

import { node } from '../../__tests__/graph'
import { useReel } from '../store'
import { linkState } from './LinkFeedback'

beforeEach(() => useReel.setState({ nodes: [], edges: [] }))

describe('link drag feedback', () => {
  it('blocks the source and its linked nodes, and marks a loop as invalid', () => {
    const [a, b, c] = [node('image', {}, 0), node('image', {}, 1), node('video', {}, 2)]
    const edges = [{ id: 'e1', source: a.id, target: b.id }, { id: 'e2', source: b.id, target: c.id }]
    useReel.setState({ nodes: [a, b, c], edges })
    expect(linkState(edges, a.id, true, b.id)).toEqual({ target: null, invalid: false, blocked: [a.id, b.id] })
    expect(linkState(edges, a.id, true, c.id)).toEqual({ target: c.id, invalid: false, blocked: [a.id, b.id] })
    expect(linkState(edges, c.id, true, a.id)).toMatchObject({ target: a.id, invalid: true })
    expect(linkState(edges, a.id, false, c.id)).toMatchObject({ target: c.id, invalid: true })
    expect(linkState(edges, a.id, true, null).target).toBeNull()
  })
})
