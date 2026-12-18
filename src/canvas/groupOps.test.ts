import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../timeline/sources', () => ({ probe: async (url: string) => ({ duration: url.includes('long') ? 6 : 4, width: 1280, height: 720 }) }))

import { media, node } from '../__tests__/graph'
import { gridGroup } from './board'
import { coverGroup } from './commands'
import { boardSelection, concatGroup, mergeGroups, moveInGroup, placeInGroup, settleDrag } from './groupOps'
import { isEdit, useReel, type ReelNode } from './store'

const child = (kind: 'image' | 'video', parent: string, x: number, y: number, url: string): ReelNode => ({ ...node(kind, { outputs: [media(url)], name: url }), parentId: parent, position: { x, y } })
const BOARD = { cols: 2, rows: 1, ratio: '16:9' }
const group = (id: string, x: number, y: number, board = false): ReelNode => ({
  ...node('group', { name: id, ...(board && { board: BOARD }) }), id, position: { x, y }, style: { width: 800, height: 400 }, selected: true,
})

beforeEach(() => useReel.setState({ nodes: [], edges: [] }))

const kids = (id: string) => useReel.getState().nodes.filter((n) => n.parentId === id)

describe('group operations', () => {
  it('merges selected groups into the first one, keeping the order', () => {
    useReel.setState({ nodes: [group('g1', 0, 0, true), group('g2', 0, 600, true), child('image', 'g1', 0, 0, 'a'), child('image', 'g1', 400, 0, 'b'), child('image', 'g2', 0, 0, 'c')], edges: [] })
    expect(mergeGroups()).toBe('g1')
    const { nodes } = useReel.getState()
    expect(nodes.some((n) => n.id === 'g2')).toBe(false)
    expect(kids('g1').sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x).map((n) => n.data.name)).toEqual(['a', 'b', 'c'])
    expect(nodes.find((n) => n.id === 'g1')!.selected).toBe(true)
  })

  it('keeps canvas positions when merging plain groups', () => {
    useReel.setState({ nodes: [group('g1', 100, 100), group('g2', 100, 900), child('image', 'g1', 40, 80, 'a'), child('image', 'g2', 40, 80, 'b')], edges: [] })
    mergeGroups(['g1', 'g2'])
    const b = kids('g1').find((n) => n.data.name === 'b')!
    const g = useReel.getState().nodes.find((n) => n.id === 'g1')!
    expect(g.position.x + b.position.x).toBe(140)
    expect(g.position.y + b.position.y).toBe(980)
  })

  it('needs two groups', () => {
    useReel.setState({ nodes: [group('g1', 0, 0)], edges: [] })
    expect(mergeGroups()).toBeNull()
  })

  it('joins the clips of a group in reading order into a smart edit', async () => {
    useReel.setState({ nodes: [group('g1', 0, 0), child('video', 'g1', 400, 0, 'second.mp4'), child('video', 'g1', 0, 0, 'long-first.mp4'), child('image', 'g1', 0, 300, 'still.png')], edges: [] })
    const id = (await concatGroup('g1'))!
    const edit = useReel.getState().nodes.find((n) => n.id === id)!
    expect(isEdit(edit)).toBe(true)
    const tl = (edit.data as unknown as { timeline: { clips: { sourceNodeId: string; startTime: number }[] } }).timeline
    const names = tl.clips.map((c) => useReel.getState().nodes.find((n) => n.id === c.sourceNodeId)!.data.name)
    expect(names).toEqual(['long-first.mp4', 'second.mp4'])
    expect(tl.clips[1].startTime).toBe(6)
    expect(useReel.getState().edges.filter((e) => e.target === id)).toHaveLength(2)
  })

  it('has nothing to join without clips', async () => {
    useReel.setState({ nodes: [group('g1', 0, 0), child('image', 'g1', 0, 0, 'a.png')], edges: [] })
    expect(await concatGroup('g1')).toBeNull()
  })

  it('moves a shot earlier or later', () => {
    useReel.setState({ nodes: [group('g1', 0, 0, true), child('image', 'g1', 0, 0, 'a'), child('image', 'g1', 400, 0, 'b')], edges: [] })
    const b = kids('g1').find((n) => n.data.name === 'b')!
    expect(placeInGroup(b.id)).toEqual({ index: 1, count: 2 })
    expect(moveInGroup(b.id, -1)).toBe(true)
    expect(placeInGroup(b.id)).toEqual({ index: 0, count: 2 })
    expect(moveInGroup(b.id, -1)).toBe(false)
  })

  it('takes a node dropped fully inside a group and releases one dragged fully out', () => {
    const loose = { ...node('image', { name: 'loose' }), position: { x: 150, y: 150 }, style: { width: 100, height: 100 } } as ReelNode
    useReel.setState({ nodes: [loose, group('g1', 100, 100)], edges: [] })
    expect(settleDrag([loose.id])).toBe(null)
    const { nodes } = useReel.getState()
    const joined = nodes.find((n) => n.id === loose.id)!
    expect([joined.parentId, joined.position]).toEqual(['g1', { x: 50, y: 50 }])
    expect(nodes.findIndex((n) => n.id === 'g1')).toBeLessThan(nodes.indexOf(joined))
    useReel.setState({ nodes: nodes.map((n) => (n.id === loose.id ? { ...n, position: { x: 900, y: 0 } } : n)) })
    settleDrag([loose.id])
    const left = useReel.getState().nodes.find((n) => n.id === loose.id)!
    expect([left.parentId, left.position]).toEqual([undefined, { x: 1000, y: 100 }])
  })

  it('leaves a node that only overlaps a group edge where it is', () => {
    const loose = { ...node('image', { name: 'loose' }), position: { x: 60, y: 150 }, style: { width: 100, height: 100 } } as ReelNode
    const member = { ...child('image', 'g1', 750, 50, 'a'), style: { width: 100, height: 100 } } as ReelNode
    useReel.setState({ nodes: [group('g1', 100, 100), loose, member], edges: [] })
    settleDrag([loose.id])
    settleDrag([member.id])
    expect(useReel.getState().nodes.map((n) => n.parentId)).toEqual([undefined, undefined, 'g1'])
  })

  it('lets a storyboard group take pictures only, up to its capacity', () => {
    const at = (kind: 'image' | 'video', name: string) => ({ ...node(kind, { name }), position: { x: 20, y: 20 }, style: { width: 100, height: 100 } }) as ReelNode
    const [clip, one, two, three] = [at('video', 'clip'), at('image', 'one'), at('image', 'two'), at('image', 'three')]
    useReel.setState({ nodes: [group('g1', 0, 0, true), clip, one, two, three], edges: [] })
    expect(settleDrag([clip.id])).toBe('images')
    expect(settleDrag([one.id, two.id, three.id])).toBe('full')
    expect(kids('g1').map((n) => n.data.name)).toEqual(['one', 'two'])
  })

  it('grows a resized frame back over the members it would cut off', () => {
    const member = { ...child('image', 'g1', 500, 200, 'a'), style: { width: 200, height: 100 } } as ReelNode
    useReel.setState({ nodes: [{ ...group('g1', 100, 100), style: { width: 300, height: 200 }, width: 300, height: 200 }, member], edges: [] })
    coverGroup('g1')
    const frame = useReel.getState().nodes[0]
    expect(Number(frame.width)).toBeGreaterThanOrEqual(700)
    expect(Number(frame.height)).toBeGreaterThanOrEqual(300)
    expect(frame.position).toEqual({ x: 100, y: 100 })
  })

  it('leaves a frame that already holds its members alone', () => {
    const member = { ...child('image', 'g1', 100, 100, 'a'), style: { width: 200, height: 100 } } as ReelNode
    const before = [{ ...group('g1', 100, 100), width: 800, height: 400 }, member]
    useReel.setState({ nodes: before, edges: [] })
    coverGroup('g1')
    expect(useReel.getState().nodes).toBe(before)
  })
})

describe('storyboard from images and grid cells sent to the canvas', () => {
  it('turns 2 to 25 loose images into a storyboard group and refuses other selections', () => {
    const pics = [0, 1, 2, 3, 4].map((i) => ({ ...node('image', { outputs: [media(`p${i}`)] }, i * 500), selected: true }))
    useReel.setState({ nodes: [...pics, { ...node('text', {}, 3000), selected: true }], edges: [] })
    expect(boardSelection()).toBeNull()
    useReel.setState({ nodes: pics, edges: [] })
    const id = boardSelection()!
    const board = useReel.getState().nodes.find((n) => n.id === id)!
    expect(board.type === 'group' && board.data.board).toMatchObject({ cols: 3, ratio: '16:9' })
    expect(kids(id)).toHaveLength(5)
  })

  it('places cells in a plain group linked from the source', () => {
    const source = node('image', { outputs: [media('grid')] })
    useReel.setState({ nodes: [source], edges: [] })
    const parts = [{ r: 0, c: 0, url: media('a'), w: 100, h: 100 }, { r: 0, c: 1, url: media('b'), w: 100, h: 100 }, { r: 1, c: 0, url: media('c'), w: 100, h: 100 }]
    const ids = gridGroup(source, parts, ({ r, c }) => `cell ${r}-${c}`)
    const { nodes, edges } = useReel.getState()
    const cells = ids.map((id) => nodes.find((n) => n.id === id)!)
    expect(cells.map((n) => n.data.name)).toEqual(['cell 0-0', 'cell 0-1', 'cell 1-0'])
    expect(new Set(cells.map((n) => n.parentId)).size).toBe(1)
    const group = nodes.find((n) => n.id === cells[0].parentId)!
    expect(group.type === 'group' && group.data.board).toBeFalsy()
    expect(edges.filter((e) => e.source === source.id)).toHaveLength(3)
    expect(cells[1].position.x).toBeGreaterThan(cells[0].position.x)
    expect(cells[2].position.y).toBeGreaterThan(cells[0].position.y)
  })
})
