import { beforeEach, describe, expect, it, vi } from 'vitest'

import { media } from '../__tests__/graph'
import { setFocusHandler } from '../canvas/focus'
import { useReel } from '../canvas/store'
import type { MediaAsset } from './assets'
import { placeAssets } from './placeAssets'

const focused = vi.fn<(ids: string[]) => void>()

beforeEach(() => {
  useReel.setState({ nodes: [], edges: [] })
  focused.mockReset()
  setFocusHandler((ids) => {
    focused(ids)
    const { nodes, edges, setGraph } = useReel.getState()
    setGraph(nodes.map((n) => ({ ...n, selected: ids.includes(n.id) })), edges)
  })
})

const asset = (id: string, items: MediaAsset['items']): MediaAsset => ({ id, name: id, type: 'other', items, created: 1 })
const image = (name: string) => ({ type: 'image' as const, data: { name, outputs: [media(`${name}.png`)], prompt: `a ${name}` }, addedAt: 1 })
const centre = { x: 0, y: 0 }

describe('placing assets', () => {
  it('makes one new node per item with a copy of its data, in a column in free space, selected and in view', () => {
    const fox = asset('fox', [image('fox')])
    const ids = placeAssets([fox, asset('note', [{ type: 'text', data: { name: 'Note', text: 'snow' }, addedAt: 1 }])], { centre })
    const { nodes } = useReel.getState()
    expect(nodes.map((n) => [n.type, n.data.name, n.data.outputs, n.data.text])).toEqual([['image', 'fox', [media('fox.png')], ''], ['text', 'Note', [], 'snow']])
    expect(nodes[0].data.prompt).toBe('a fox')
    expect(nodes[0].position.x).toBe(nodes[1].position.x)
    expect(nodes[1].position.y).toBeGreaterThan(nodes[0].position.y)
    expect(ids).toEqual(nodes.map((n) => n.id))
    expect(focused).toHaveBeenCalledWith(ids)
    expect(nodes.every((n) => n.selected)).toBe(true)
    nodes[0].data.outputs.push('changed')
    expect(fox.items[0].data.outputs).toEqual([media('fox.png')])
    expect(nodes.some((n) => n.id === 'fox')).toBe(false)
  })

  it('places at a drop point without moving the view', () => {
    placeAssets([asset('fox', [image('fox')])], { at: { x: 500, y: 300 }, centre })
    const [n] = useReel.getState().nodes
    expect(n.position).toEqual({ x: 500, y: 300 })
    expect(n.selected).toBe(true)
    expect(focused).not.toHaveBeenCalled()
  })

  it('lays a folder out in a square grid inside a group named after it', () => {
    const list = ['a', 'b', 'c', 'd', 'e'].map((x) => asset(x, [image(x)]))
    const [group] = placeAssets(list, { centre, group: 'Props' })
    const { nodes } = useReel.getState()
    const box = nodes.find((n) => n.id === group)!
    expect([box.type, box.data.name, box.selected]).toEqual(['group', 'Props', true])
    const kids = nodes.filter((n) => n.parentId === group)
    expect(kids).toHaveLength(5)
    expect(new Set(kids.map((n) => n.position.x)).size).toBe(3)
    expect(new Set(kids.map((n) => n.position.y)).size).toBe(2)
    expect(focused).toHaveBeenCalledWith([group])
  })

  it('groups even a folder of one and places nothing for no items', () => {
    expect(placeAssets([asset('empty', [])], { centre, group: 'X' })).toEqual([])
    const [group] = placeAssets([asset('a', [image('a')])], { centre, group: 'One' })
    expect(useReel.getState().nodes.filter((n) => n.parentId === group)).toHaveLength(1)
  })
})
