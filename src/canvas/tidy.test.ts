import { beforeEach, describe, expect, it } from 'vitest'

import { node } from '../__tests__/graph'
import { useReel, type ReelNode } from './store'
import { tidy, tidyWorkflow } from './tidy'

const edge = (a: ReelNode, b: ReelNode) => ({ id: `e-${a.id}-${b.id}`, source: a.id, target: b.id })
const at = (n: ReelNode, x: number, y: number) => ({ ...n, position: { x, y }, measured: { width: 396, height: 300 } })
const grid = (v: number) => Math.round(v / 12) * 12
const pos = (id: string) => useReel.getState().nodes.find((n) => n.id === id)!.position

beforeEach(() => useReel.setState({ nodes: [], edges: [] }))

describe('tidy', () => {
  it('lays out each workflow as its own block, left to right, side by side in reading order', async () => {
    const [a, b, c, d] = [at(node('image', {}, 0), 0, 0), at(node('video', {}, 1), 50, 900), at(node('image', {}, 2), 3000, 2000), at(node('video', {}, 3), 10, 3000)]
    useReel.setState({ nodes: [a, b, c, d], edges: [edge(a, b), edge(c, d)] })
    expect(await tidy()).toBe(true)
    expect(pos(a.id)).toEqual({ x: 0, y: 0 })
    expect(pos(b.id)).toEqual({ x: grid(396 + 200), y: 0 })
    expect(pos(c.id)).toEqual({ x: grid(396 + 200 + 396 + 150), y: 0 })
    expect(pos(d.id)).toEqual({ x: grid(396 + 200 + 396 + 150 + 396 + 200), y: 0 })
  })

  it('puts the nodes feeding one node in a column, a node gap apart', async () => {
    const [a, b, c] = [at(node('image', {}, 0), 0, 0), at(node('image', {}, 1), 0, 900), at(node('video', {}, 2), 900, 0)]
    useReel.setState({ nodes: [a, b, c], edges: [edge(a, c), edge(b, c)] })
    await tidy()
    expect(pos(a.id).x).toBe(pos(b.id).x)
    expect(Math.abs(pos(b.id).y - pos(a.id).y)).toBe(grid(300 + 100))
    expect(pos(c.id).x).toBe(pos(a.id).x + grid(396 + 200))
  })

  it('wraps blocks onto a new row past the row width', async () => {
    const wide = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => at(node('image', {}, i), i * 10, 0))
    useReel.setState({ nodes: wide, edges: [] })
    await tidy()
    expect(wide.map((n) => pos(n.id).y)).toEqual([0, 0, 0, 0, 0, 0, 456, 456])
    expect(pos(wide[6].id).x).toBe(0)
  })

  it('says nothing changed when the canvas is already tidy', async () => {
    const [a, b] = [at(node('image', {}, 0), 0, 0), at(node('video', {}, 1), 0, 500)]
    useReel.setState({ nodes: [a, b], edges: [edge(a, b)] })
    expect(await tidy()).toBe(true)
    expect(await tidy()).toBe(false)
  })
})

describe('tidy one workflow', () => {
  it('moves only the workflow of the node and refuses a node without links', async () => {
    const [a, b, c] = [at(node('image', {}, 0), 0, 0), at(node('video', {}, 1), 0, 500), at(node('image', {}, 2), 5000, 5000)]
    useReel.setState({ nodes: [a, b, c], edges: [edge(a, b)] })
    expect(await tidyWorkflow(c.id)).toBeNull()
    expect(await tidyWorkflow(b.id)).toEqual({ ids: [a.id, b.id], changed: true })
    expect(pos(b.id)).toEqual({ x: grid(396 + 200), y: 0 })
    expect(pos(c.id)).toEqual({ x: 5000, y: 5000 })
    expect(await tidyWorkflow(a.id)).toEqual({ ids: [a.id, b.id], changed: false })
  })
})
