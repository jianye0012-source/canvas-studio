import { beforeEach, describe, expect, it } from 'vitest'

import { node } from '../__tests__/graph'
import { useReel } from '../canvas/store'
import { nodeState, pickRows, planRows, runPicked } from './planNodes'

beforeEach(() => useReel.setState({ nodes: [], edges: [] }))

describe('plan execution table', () => {
  const done = node('image', { outputs: ['/api/view?filename=a.png'] }, 1)
  const running = node('video', { job: { id: 'p1' } as never }, 2)
  const failed = node('image', { error: 'boom' }, 3)
  const waiting = node('video', {}, 4)
  const nodes = [done, running, failed, waiting]

  it('reads each node state from the canvas', () => {
    expect(nodes.map(nodeState)).toEqual(['done', 'running', 'failed', 'waiting'])
    expect(nodeState(undefined)).toBe('missing')
    expect(nodeState(node('text', { text: 'hi' }))).toBe('done')
  })

  it('lists step nodes once, in step order, and keeps removed ones', () => {
    const rows = planRows([{ title: 'Shots', nodes: [done.id, failed.id] }, { title: 'Videos', nodes: [running.id, waiting.id, done.id, 'gone'] }, { title: 'Talk' }], nodes)
    expect(rows.map((r) => [r.step, r.state])).toEqual([['Shots', 'done'], ['Shots', 'failed'], ['Videos', 'running'], ['Videos', 'waiting'], ['Videos', 'missing']])
  })

  it('quick picks by state and kind and never picks removed nodes', () => {
    const rows = planRows([{ title: 'All', nodes: [...nodes.map((n) => n.id), 'gone'] }], nodes)
    expect(pickRows(rows, 'waiting')).toEqual([failed.id, waiting.id])
    expect(pickRows(rows, 'video')).toEqual([running.id, waiting.id])
    expect(pickRows(rows, 'image')).toEqual([done.id, failed.id])
    expect(pickRows(rows, 'all')).toHaveLength(4)
    expect(pickRows(rows, 'none')).toEqual([])
  })

  it('skips nodes that cannot start', async () => {
    useReel.setState({ nodes: [running, waiting] })
    const out = await runPicked([running.id, waiting.id, 'gone'])
    expect(out.started).toEqual([])
    expect(out.skipped).toEqual([running.id, waiting.id, 'gone'])
  })
})

describe('plan rows per step', () => {
  it('lists what a step makes, not the inputs it uses, and reads an edit by its export', () => {
    const img = node('image', { outputs: ['/api/view?filename=a.png'] }, 1)
    const vid = node('video', {}, 2)
    const cut = node('video', { op: { type: 'concat' }, timeline: { clips: [{ id: 'c', type: 'video', zIndex: 0, startTime: 0, duration: 5 }], videoTrackCount: 1 } } as never, 3)
    useReel.setState({ nodes: [img, vid, cut], edges: [{ id: 'e1', source: img.id, target: vid.id }] })
    const rows = planRows([{ title: '三段图生视频', nodes: [img.id, vid.id] }, { title: '剪辑', nodes: [cut.id] }], useReel.getState().nodes)
    expect(rows.map((r) => [r.step, r.id, r.state])).toEqual([['三段图生视频', vid.id, 'waiting'], ['剪辑', cut.id, 'cut']])
    useReel.getState().patch(cut.id, { exported: 'v-out' })
    expect(nodeState(useReel.getState().nodes[2])).toBe('done')
  })
})
