import { describe, expect, it } from 'vitest'

import { media, node } from '../__tests__/graph'
import { editData } from '../canvas/store'
import { planCut } from './assemble'

const script = { ...node('script', { script: { title: 'T', shots: [{ id: 'sa', number: 1 }, { id: 'sb', number: 2 }, { id: 'sc', number: 3 }], characters: [], scenes: [] } as never }), id: 's-1' }
const video = (id: string, ref: string, out = true) => ({ ...node('video', { scriptRef: ref, outputs: out ? [media(`${id}.mp4`)] : [] }), id })
const voice = (id: string, ref: string) => ({ ...node('audio', { scriptRef: ref, outputs: [media(`${id}.wav`)] }), id })

describe('assemble a final cut', () => {
  const nodes = [
    script, video('v-a', 's-1:videosa'), video('v-b', 's-1:videosb', false), video('v-c', 's-1:videosc'),
    voice('a-1', 's-1:voicesa#0'), voice('a-2', 's-1:voicesc#0'), voice('a-3', 's-1:voicesc#1'),
  ]

  it('takes shot videos in shot order with their voice-overs and lists missing shots', () => {
    const plan = planCut({ script: 's-1' }, nodes)
    expect(plan.videos.map((v) => v.id)).toEqual(['v-a', 'v-c'])
    expect(plan.voices.map((v) => [v.node.id, v.shot])).toEqual([['a-1', 0], ['a-2', 1], ['a-3', 1]])
    expect(plan.missing).toEqual(['2'])
    expect(planCut({ script: 's-1', voiceovers: false }, nodes).voices).toEqual([])
  })

  it('takes listed videos in the given order and skips edit nodes and empty ones', () => {
    const edit = { ...node('video', editData() as never), id: 'v-edit' }
    const plan = planCut({ ids: ['v-c', 'v-a', 'v-b', 'v-edit'] }, [...nodes, edit])
    expect(plan.videos.map((v) => v.id)).toEqual(['v-c', 'v-a'])
    expect(plan.missing).toEqual(['v-b', 'v-edit'])
  })

  it('rejects a node that is not a script', () => {
    expect(() => planCut({ script: 'v-a' }, nodes)).toThrow('not a script node')
  })
})
