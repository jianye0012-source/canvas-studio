import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../timeline/sources', () => ({ probe: async (url: string) => ({ duration: url.includes('long') ? 6 : 4, width: 1280, height: 720 }) }))

import { media, node } from '../__tests__/graph'
import { concatGroup, mergeGroups, moveInGroup, placeInGroup } from './groupOps'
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
})
