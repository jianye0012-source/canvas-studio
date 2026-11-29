import { beforeEach, describe, expect, it } from 'vitest'

import { besideSource, freeNear, freeSpot, gridSpots, rightOf } from './placement'
import { useReel } from './store'
import { node } from '../__tests__/graph'

beforeEach(() => useReel.setState({ nodes: [], edges: [] }))

describe('placement', () => {
  it('lays several new nodes out in a grid without overlap', () => {
    const spots = gridSpots({ x: 0, y: 0 }, 5)
    const [w, h] = spots.cell
    expect(spots).toHaveLength(5)
    for (const [i, a] of spots.entries()) for (const b of spots.slice(i + 1)) {
      expect(Math.abs(a.x - b.x) >= w || Math.abs(a.y - b.y) >= h).toBe(true)
    }
  })

  it('sizes a node that has not been drawn by its aspect', () => {
    const wide = { ...node('image', { aspect: 16 / 9 }), position: { x: 0, y: 0 } }
    useReel.setState({ nodes: [wide], edges: [] })
    expect(rightOf(wide).x).toBeGreaterThan(600)
    expect(freeSpot({ x: 100, y: 0 }, 350, 350).y).toBeGreaterThan(0)
  })
})

describe('free spots', () => {
  const at = (id: string, x: number, y: number, extra: object = {}) => ({ ...node('image'), id, position: { x, y }, measured: { width: 350, height: 350 }, ...extra })

  it('measures nodes inside a group where they are on the canvas', () => {
    const group = { ...at('g', 1000, 1000), type: 'group' as const, measured: undefined, style: { width: 800, height: 500 } }
    const inside = at('in', 40, 60, { parentId: 'g' })
    useReel.setState({ nodes: [group, inside] as never, edges: [] })
    // right of the member is still inside the group: the spot moves below the group
    const spot = rightOf(inside as never)
    expect(spot.x).toBe(1040 + 350 + 120)
    expect(spot.y).toBeGreaterThanOrEqual(1500)
    // the member's own offset inside the group is not a place on the canvas
    expect(freeSpot({ x: 40, y: 60 }, 350, 350)).toEqual({ x: 40, y: 60 })
  })

  it('puts each new node clear of the ones before it', () => {
    const source = at('s', 0, 0)
    useReel.setState({ nodes: [source, at('other', 470, 100)] as never, edges: [] })
    const spots: { x: number; y: number }[] = []
    for (let i = 0; i < 3; i++) {
      const spot = rightOf(source as never)
      spots.push(spot)
      useReel.setState({ nodes: [...useReel.getState().nodes, at(`n${i}`, spot.x, spot.y)] as never })
    }
    const boxes = [{ x: 470, y: 100 }, ...spots]
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(Math.abs(a.x - b.x) >= 350 || Math.abs(a.y - b.y) >= 350).toBe(true)
  })
})

describe('agent placement', () => {
  const box = (id: string, x: number, y: number, w = 622, h = 350) => ({ ...node('image'), id, position: { x, y }, measured: { width: w, height: h } })
  const apart = (a: { x: number; y: number }, b: { x: number; y: number }, w = 622, h = 350) => Math.abs(a.x - b.x) >= w || Math.abs(a.y - b.y) >= h

  it('nudges a node sideways off a node it would cover, keeping the row', () => {
    useReel.setState({ nodes: [box('a', 0, 0)] as never, edges: [] })
    expect(freeNear({ x: 400, y: 0 }, 622, 350)).toEqual({ x: 662, y: 0 })
    expect(freeNear({ x: 2000, y: 0 }, 622, 350)).toEqual({ x: 2000, y: 0 })
  })

  it('puts results of a row of sources under them and of a column beside them', () => {
    const row = [box('a', 0, 0), box('b', 742, 0), box('c', 1484, 0)]
    useReel.setState({ nodes: row as never, edges: [] })
    const spots = row.map((s) => besideSource(s as never, 622, 350))
    expect(spots.map((p) => p.x)).toEqual([0, 742, 1484])
    expect(new Set(spots.map((p) => p.y)).size).toBe(1)
    const column = [box('a', 0, 0), box('b', 0, 410)]
    useReel.setState({ nodes: column as never, edges: [] })
    expect(column.map((s) => besideSource(s as never, 622, 350))).toEqual([{ x: 742, y: 0 }, { x: 742, y: 410 }])
  })

  it('stacks several results of one source in a column', () => {
    const source = box('s', 0, 0)
    useReel.setState({ nodes: [source] as never, edges: [] })
    const placed = []
    for (let i = 0; i < 3; i++) {
      const spot = besideSource(source as never, 622, 350)
      placed.push(spot)
      useReel.setState({ nodes: [...useReel.getState().nodes, box(`k${i}`, spot.x, spot.y)] as never, edges: [...useReel.getState().edges, { id: `e${i}`, source: 's', target: `k${i}` }] })
    }
    expect(placed.map((p) => p.x)).toEqual([742, 742, 742])
    for (const [i, a] of placed.entries()) for (const b of placed.slice(i + 1)) expect(apart(a, b)).toBe(true)
  })

  it('keeps a result of a grouped source clear of the group frame', () => {
    const group = { ...box('g', 0, 0), type: 'group' as const, measured: undefined, style: { width: 1400, height: 500 } }
    const inside = { ...box('in', 40, 80), parentId: 'g' }
    const mate = { ...box('m', 740, 80), parentId: 'g' }
    useReel.setState({ nodes: [group, inside, mate] as never, edges: [] })
    const spot = besideSource(inside as never, 622, 350)
    expect(spot.x >= 1440 || spot.y >= 560).toBe(true)
  })
})
