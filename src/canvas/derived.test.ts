import { describe, expect, it } from 'vitest'

import { childrenOf, edgeTargets, scriptMembers, selectedCount, selectedIds } from './derived'
import type { ReelNode } from './store'

const node = (id: string, extra: Partial<ReelNode> = {}, data: Record<string, unknown> = {}) =>
  ({ id, type: 'image', position: { x: 0, y: 0 }, data: { name: id, outputs: [], ...data }, ...extra }) as ReelNode

describe('derived indexes', () => {
  const nodes = [
    node('g1', { type: 'group' } as Partial<ReelNode>),
    node('a', { parentId: 'g1', selected: true }),
    node('b', { parentId: 'g1' }, { scriptRef: 's1:shots@k1' }),
    node('c', { selected: true }, { scriptRef: 's1:asset1' }),
    node('d', {}, { scriptRef: 's2:asset1' }),
  ]

  it('counts and lists the selection', () => {
    expect(selectedCount(nodes)).toBe(2)
    expect(selectedIds(nodes)).toEqual(['a', 'c'])
  })

  it('groups children by parent', () => {
    expect(childrenOf(nodes, 'g1').map((n) => n.id)).toEqual(['a', 'b'])
    expect(childrenOf(nodes, 'nope')).toEqual([])
  })

  it('groups nodes by the script their scriptRef points at', () => {
    expect(scriptMembers(nodes, 's1').map((n) => n.id)).toEqual(['b', 'c'])
    expect(scriptMembers(nodes, 's2').map((n) => n.id)).toEqual(['d'])
  })

  it('caches per array: the same array gives the same result object, a new array is rebuilt', () => {
    expect(selectedIds(nodes)).toBe(selectedIds(nodes))
    const moved = nodes.map((n) => (n.id === 'a' ? { ...n, position: { x: 5, y: 5 } } : n))
    expect(selectedIds(moved)).not.toBe(selectedIds(nodes))
    expect(selectedIds(moved)).toEqual(selectedIds(nodes))
  })

  it('collects edge targets', () => {
    const edges = [{ id: 'e1', source: 'a', target: 'b' }, { id: 'e2', source: 'b', target: 'c' }]
    expect([...edgeTargets(edges)].sort()).toEqual(['b', 'c'])
  })
})
