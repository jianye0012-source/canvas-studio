import { beforeEach, describe, expect, it } from 'vitest'

import { media, node } from '../__tests__/graph'
import { editData, nodeById, useReel } from '../canvas/store'
import { finishRender } from '../timeline/export'
import runNodes from './commands/run_nodes'
import waitNodes from './commands/wait_nodes'

beforeEach(() => useReel.setState({ nodes: [], edges: [] }))

const edit = (extra = {}) => {
  const n = node('video', { ...editData('Ad'), ...extra })
  useReel.setState({ nodes: [n], edges: [] })
  return n
}

describe('smart edit export through the agent tools', () => {
  it('lands the export in the node reserved when it started and reports it', async () => {
    const cut = edit({ job: { id: 'p1', started: 0, result: 'r', target: 'v-result' } })
    useReel.getState().patch(cut.id, { job: null })
    finishRender(cut.id, media('cut.mp4'), 'v-result')
    expect(nodeById('v-result')?.data.outputs).toEqual([media('cut.mp4')])
    const { nodes } = await waitNodes({ ids: [cut.id], timeout_s: 1 })
    expect(nodes[0]).toMatchObject({ status: 'done', exported: true, result_node: 'v-result', output: media('cut.mp4') })
  })

  it('skips a second export while one runs and points at its result node', async () => {
    const cut = edit({ job: { id: 'p1', started: 0, result: 'r', target: 'v-next' } })
    const out = await runNodes({ ids: [cut.id] })
    expect(out.started).toEqual([])
    expect(out.skipped[0]).toMatchObject({ id: cut.id, result_node: 'v-next' })
    expect(out.skipped[0].reason).toContain('already running')
  })

  it('says an edit that was never exported is cut but not exported', async () => {
    const cut = edit()
    const { nodes } = await waitNodes({ ids: [cut.id], timeout_s: 1 })
    expect(nodes[0]).toMatchObject({ status: 'idle', exported: false })
  })
})
