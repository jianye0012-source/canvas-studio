import { beforeEach, describe, expect, it } from 'vitest'

import { media, node } from '../__tests__/graph'
import { t } from '../platform/i18n'
import { clearGroup, liveOrder, makeBoard, slotAt } from './board'
import { useReel, type ReelNode } from './store'

const group = (name: string): ReelNode => ({ ...node('group', { name }), id: 'g', position: { x: 0, y: 0 }, style: { width: 800, height: 400 } })
const cell = (i: number): ReelNode => ({ ...node('image', { outputs: [media(`c${i}`)] }), id: `c${i}`, parentId: 'g', position: { x: i * 700, y: 0 } })
const name = () => useReel.getState().nodes.find((n) => n.id === 'g')!.data.name

beforeEach(() => useReel.setState({ nodes: [], edges: [] }))

describe('storyboard group names', () => {
  it('keeps a name the user gave and counts cells in a default one', () => {
    useReel.setState({ nodes: [group('My shots'), cell(0), cell(1)], edges: [] })
    makeBoard('g')
    expect(name()).toBe('My shots')
    useReel.setState({ nodes: [group(`${t('node.group')} 3`), cell(0), cell(1), cell(2)], edges: [] })
    makeBoard('g')
    expect(name()).toBe(t('board.name', 3))
    clearGroup('g')
    expect(name()).toBe(t('board.name', 0))
  })
})

describe('live order while dragging a cell', () => {
  it('moves the other cells to make room at the slot under the dragged cell', () => {
    useReel.setState({ nodes: [group('g'), cell(0), cell(1), cell(2)], edges: [] })
    makeBoard('g')
    const board = { cols: 2, rows: 2, ratio: '16:9' }
    const nodes = useReel.getState().nodes.map((n) => (n.id === 'c2' ? { ...n, dragging: true, position: { ...slotAt(0, 2, board) } } : n))
    const live = liveOrder(nodes, 'g')!
    expect(live.cell).toBe('c2')
    expect(live.at).toEqual({ x: slotAt(0, 2, board).x, y: slotAt(0, 2, board).y })
    const at = (id: string) => live.nodes.find((n) => n.id === id)!.position
    expect(at('c0')).toEqual({ x: slotAt(1, 2, board).x, y: slotAt(1, 2, board).y })
    expect(at('c1')).toEqual({ x: slotAt(2, 2, board).x, y: slotAt(2, 2, board).y })
  })

  it('makes room for a loose picture dragged over the group, and ignores one outside it', () => {
    useReel.setState({ nodes: [group('g'), cell(0), cell(1)], edges: [] })
    makeBoard('g')
    const loose = (x: number, y: number): ReelNode => ({ ...node('image', { outputs: [media('z')] }), id: 'z', position: { x, y }, dragging: true })
    const board = { cols: 2, rows: 2, ratio: '16:9' }
    const live = liveOrder([...useReel.getState().nodes, loose(slotAt(0, 2, board).x, slotAt(0, 2, board).y)], 'g')!
    expect(live.cell).toBe('z')
    expect(live.nodes.find((n) => n.id === 'c0')!.position).toEqual({ x: slotAt(1, 2, board).x, y: slotAt(1, 2, board).y })
    expect(liveOrder([...useReel.getState().nodes, loose(5000, 5000)], 'g')).toBeNull()
  })
})
