import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../platform/media', async (real) => ({ ...(await real<object>()), videoDims: async () => [1280, 720, 5.167] }))

import { media, node } from '../__tests__/graph'
import { editData, useReel } from '../canvas/store'
import { editTimeline, getTimeline } from './agent'

beforeEach(() => useReel.setState({ nodes: [], edges: [] }))

describe('get_timeline', () => {
  it('reports the exported length with transitions blended across the cut, and each clip on the timeline', async () => {
    const shots = ['a', 'b', 'c'].map((k, i) => ({ ...node('video', { outputs: [media(`${k}.mp4`)] }, i), id: `v-${k}` }))
    const cut = { ...node('video', editData('Ad')), id: 'v-edit' }
    useReel.setState({ nodes: [...shots, cut], edges: shots.map((s) => ({ id: `e-${s.id}`, source: s.id, target: cut.id })) })
    const dissolve = { type: 'dissolve', duration: 0.5 }
    await editTimeline({ id: cut.id, clips: shots.map((s, i) => ({ source: s.id, ...(i ? { transition: dissolve } : {}) })), subtitles: [{ start: 1, end: 3, text: 'hi' }] })
    const tl = await getTimeline({ id: cut.id })
    expect(tl.total_duration).toBe(15.501)
    expect(tl.clips.map((c) => [c.start, c.end])).toEqual([[0, 5.167], [5.167, 10.334], [10.334, 15.501]])
    expect(tl.subtitles[0]).toMatchObject({ start: 1, end: 3 })
  })

  it('keeps the fades and the length of a short piece of sound', async () => {
    const shot = { ...node('video', { outputs: [media('a.mp4')] }), id: 'v-a' }
    const cut = { ...node('video', editData('Ad')), id: 'v-edit' }
    useReel.setState({ nodes: [shot, cut], edges: [] })
    await editTimeline({ id: cut.id, clips: [{ source: shot.id }], audio: [{ source: shot.id, start: 0, fade_in: 1, fade_out: 2.5 }, { source: shot.id, start: 5, in: 2, out: 2.168 }] })
    const { audio } = await getTimeline({ id: cut.id })
    expect(audio[0]).toMatchObject({ fade_in: 1, fade_out: 2.5 })
    expect(audio[1]).toMatchObject({ start: 5, end: 5.168 })
    expect(audio[1]).not.toHaveProperty('fade_in')
  })
})
