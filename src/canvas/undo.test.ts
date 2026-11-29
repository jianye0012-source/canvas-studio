import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { media, node } from '../__tests__/graph'
import { canUndo, startHistory, undo } from './undo'
import { nodeById, useReel, type ReelNode } from './store'

const A = media('a.png')
const B = media('b.png')

let stop: () => void

const settle = () => vi.advanceTimersByTime(400)
const shown = (id: string) => { const n = nodeById(id)!; return n.data.outputs[n.data.current] }
const { patch } = useReel.getState()

function start(nodes: ReelNode[], edges: { id: string; source: string; target: string }[] = []) {
  useReel.setState({ nodes, edges })
  stop = startHistory()
}

beforeEach(() => vi.useFakeTimers())

afterEach(() => {
  stop()
  vi.useRealTimers()
})

describe('history', () => {
  it('keeps a finished generation out of undo', () => {
    const n = node('image', { outputs: [A] })
    start([n])
    patch(n.id, { job: { id: 'p1', started: 1, result: '9' } })
    settle()
    patch(n.id, { job: null, outputs: [B, A], current: 0 })
    settle()
    expect(canUndo()).toBe(false)
    undo()
    expect(nodeById(n.id)!.data.outputs).toEqual([B, A])
    expect(shown(n.id)).toBe(B)
  })

  it('undoes switching to an older version', () => {
    const n = node('image', { outputs: [B, A] })
    start([n])
    patch(n.id, { current: 1 })
    settle()
    expect(shown(n.id)).toBe(A)
    undo()
    expect(shown(n.id)).toBe(B)
  })

  it('moves a node back without touching its outputs', () => {
    const n = node('image', { outputs: [B, A], current: 1 })
    start([n])
    useReel.setState({ nodes: [{ ...nodeById(n.id)!, position: { x: 300, y: 200 } }] })
    settle()
    undo()
    expect(nodeById(n.id)!.position).toEqual({ x: 0, y: 0 })
    expect(nodeById(n.id)!.data.outputs).toEqual([B, A])
    expect(shown(n.id)).toBe(A)
  })

  it('keeps a newer result shown when undoing an earlier move', () => {
    const n = node('image', { outputs: [A] })
    start([n])
    useReel.setState({ nodes: [{ ...nodeById(n.id)!, position: { x: 300, y: 200 } }] })
    settle()
    patch(n.id, { job: { id: 'p1', started: 1, result: '9' } })
    settle()
    patch(n.id, { job: null, outputs: [B, A], current: 0 })
    settle()
    undo()
    expect(nodeById(n.id)!.position).toEqual({ x: 0, y: 0 })
    expect(nodeById(n.id)!.data.outputs).toEqual([B, A])
    expect(shown(n.id)).toBe(B)
  })

  it('undoes replacing the shown image without dropping the replacement', () => {
    const n = node('image', { outputs: [A] })
    start([n])
    patch(n.id, { outputs: [B, A], current: 0 })
    settle()
    undo()
    expect(shown(n.id)).toBe(A)
    expect(nodeById(n.id)!.data.outputs).toEqual([B, A])
  })

  it('brings a deleted node back with its outputs and links', () => {
    const src = node('image', { outputs: [B, A] })
    const dst = node('video', {}, 1)
    const edge = { id: `e-${src.id}-${dst.id}`, source: src.id, target: dst.id }
    start([src, dst], [edge])
    useReel.getState().setGraph([nodeById(dst.id)!], [])
    settle()
    expect(nodeById(src.id)).toBeUndefined()
    undo()
    expect(nodeById(src.id)!.data.outputs).toEqual([B, A])
    expect(useReel.getState().edges).toEqual([edge])
  })
})
