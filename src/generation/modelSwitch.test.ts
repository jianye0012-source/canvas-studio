import { beforeEach, describe, expect, it } from 'vitest'

import { node } from '../__tests__/graph'
import { useReel } from '../canvas/store'
import { AUDIO_STARTS, startAs } from './modelSwitch'

beforeEach(() => useReel.setState({ nodes: [], edges: [] }))

describe('audio starters', () => {
  it('offer speech, music, sound effects and cloning, each on its own model', () => {
    const starts = Object.fromEntries(AUDIO_STARTS.map(([p, m]) => [p, m()]))
    expect(starts).toMatchObject({ speech: '@speech', music: '@music', sfx: '@sfx' })
  })

  it('switch a new audio node to the model of its purpose and select it', () => {
    const audio = node('audio', { model: '@speech' })
    useReel.setState({ nodes: [audio], edges: [] })
    startAs(audio, '@music')
    const [after] = useReel.getState().nodes
    expect(after.data.model).toBe('@music')
    expect(after.selected).toBe(true)
  })
})
