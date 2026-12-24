import { beforeEach, describe, expect, it } from 'vitest'

import { media, node } from '../../__tests__/graph'
import { useBot } from '../../agent/bot'
import { useAgentMode } from '../../agent/modes'
import { upstream, useReel } from '../../canvas/store'
import { useUi } from '../../canvas/ui/uiState'
import { sendPicked, toAgent } from './assetActions'

const fox = { name: 'Fox', kind: 'image' as const, src: media('fox.png') }

beforeEach(() => {
  useReel.setState({ nodes: [], edges: [] })
  useAgentMode.setState({ attached: [] })
  useBot.setState({ open: false })
  useUi.setState({ pickTo: null })
})

describe('what the asset library dialog applies', () => {
  it('goes to the canvas when the dialog was opened on its own', () => {
    expect(sendPicked([fox])).toBe(false)
    expect(useReel.getState().nodes).toEqual([])
  })

  it('becomes attachments of the agent when the agent opened it', () => {
    useUi.setState({ pickTo: 'agent' })
    expect(sendPicked([fox, { name: 'Run', kind: 'video', src: media('run.mp4') }])).toBe(true)
    expect(useAgentMode.getState().attached).toEqual([{ id: '', ...fox }, { id: '', name: 'Run', kind: 'video', src: media('run.mp4') }])
    expect(useBot.getState().open).toBe(true)
  })

  it('becomes references of the generator that opened it', () => {
    const target = { ...node('video', {}, 0), position: { x: 1000, y: 0 } }
    useReel.setState({ nodes: [target], edges: [] })
    useUi.setState({ pickTo: { refs: target.id } })
    expect(sendPicked([fox])).toBe(true)
    expect(upstream(target.id).map((n) => [n.type, n.data.name, n.data.outputs])).toEqual([['image', 'Fox', [fox.src]]])
  })

  it('attaches every picture and clip of the assets sent to the agent', () => {
    toAgent([{ id: 'a', name: 'Lamp', type: 'prop', created: 1, items: [
      { type: 'video', data: { outputs: [media('lamp.mp4')] }, addedAt: 1 }, { type: 'text', data: { text: 'note' }, addedAt: 1 }, { type: 'image', data: { outputs: [media('l2.png')] }, addedAt: 1 },
    ] }])
    expect(useAgentMode.getState().attached.map((a) => [a.name, a.kind, a.src])).toEqual([['Lamp', 'video', media('lamp.mp4')], ['Lamp', 'image', media('l2.png')]])
  })
})
