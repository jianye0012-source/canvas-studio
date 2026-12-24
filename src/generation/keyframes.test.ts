import { beforeEach, describe, expect, it } from 'vitest'

import { canvas, expectBuilt, media, node } from '../__tests__/graph'
import { useReel, type ReelNode } from '../canvas/store'
import { OVERLAP } from './continuation'
import { buildGraph } from './generate'
import { keyframeSlots, keyframeSpans, keyframesProblem, keyframeStep, keyframeTimes, parseKeyframes } from './keyframes'
import { defaultSettings } from './settings'
import { KEEP } from './soundtrack'
import { placeKeyframe } from './ui/Keyframes'

beforeEach(() => useReel.setState({ nodes: [], edges: [] }))

const still = (name: string, y: number, w = 1536, h = 640) => node('image', { name, outputs: [media(name, w, h)] }, y)

const keys = (at: (number | undefined)[]) => at.map((t, i) => ({ node: '', ...(t !== undefined && i ? { at: t } : {}) }))

type Plan = Parameters<typeof keyframeStep>[0]

const join = (built: { task?: unknown }) => ((built.task as { params: { timeline: { duration: number; audio: unknown[]; video: { start: number; offset: number; muted?: boolean }[] } } }).params.timeline)

describe('keyframe times', () => {
  it('spreads missing times evenly with the last keyframe at the end', () => {
    expect(keyframeTimes([{}, {}, {}], 10)).toEqual([0, 5, 10])
    expect(keyframeTimes([{}, {}, {}, { at: 6 }], 12)).toEqual([0, 2, 4, 6])
    expect(keyframeTimes([{ at: 3 }, { at: 4 }], 8)).toEqual([0, 4])
  })

  it('gives each take the gap to the next keyframe and a tail after an early last keyframe', () => {
    const spans = keyframeSpans([0, 3.5, 7], 10)
    expect(spans.tail).toBe(true)
    expect(spans.at).toEqual([0, 84, 168])
    expect(spans.lengths).toEqual([84, 84, 72])
    expect(spans.keep).toEqual(spans.lengths)
    expect(spans.frames).toBe(240)
    expect(spans.keep.reduce((a, b) => a + b, 0)).toBe(240)
  })

  it('ends on the last keyframe when it is at the end', () => {
    const spans = keyframeSpans([0, 4, 8], 8)
    expect(spans.tail).toBe(false)
    expect(spans.lengths).toHaveLength(2)
    expect(spans.frames).toBe(192)
    expect(spans.at).toEqual([0, 96, 192])
  })

  it('reports keyframes too close, too far or past the end', () => {
    expect(keyframesProblem(3, [0, 4, 8], 8)).toBeNull()
    expect(keyframesProblem(1, [0], 8)).toBeTruthy()
    expect(keyframesProblem(3, [0, 0.5, 8], 8)).toBe('kf.gap')
    expect(keyframesProblem(2, [0, 15], 15)).toBe('kf.gap')
    expect(keyframesProblem(2, [0, 6], 5)).toBeTruthy()
    expect(keyframesProblem(2, [0, 2], 20)).toBe('kf.tail')
  })

  it('keeps a dragged pin between its neighbours', () => {
    expect(placeKeyframe([0, 4, 8], 1, 7.9, 10)).toBe(7)
    expect(placeKeyframe([0, 4, 8], 1, 0.2, 10)).toBe(1)
    expect(placeKeyframe([0, 4, 8], 2, 12, 10)).toBe(10)
    expect(placeKeyframe([0, 4, 8], 0, 3, 10)).toBe(0)
  })
})

describe('keyframe slots', () => {
  it('follows the saved order and appends newly linked images', () => {
    const [a, b, c] = [still('a.png', 0), still('b.png', 1), still('c.png', 2)]
    const video = canvas(node('video', { settings: { ...defaultSettings('video'), keyframes: [{ node: c.id, prompt: 'turn' }, { node: a.id, at: 0 }, { node: 'gone' }] } }), [a, b, c])
    const slots = keyframeSlots(video)
    expect(slots.map((s) => s.name)).toEqual(['c.png', 'a.png', 'b.png'])
    expect(slots[0].prompt).toBe('turn')
  })

  it('validates agent keyframe lists against the linked images', () => {
    expect(parseKeyframes([{ node: 'i-1' }, { node: 'i-2', at: 4, prompt: 'run' }], ['i-1', 'i-2'])).toEqual([{ node: 'i-1' }, { node: 'i-2', at: 4, prompt: 'run' }])
    expect(parseKeyframes(null, [])).toBeUndefined()
    expect(() => parseKeyframes({}, [])).toThrow('keyframes must be a list')
    expect(() => parseKeyframes([{ node: 'i-9' }], ['i-1'])).toThrow('i-9 is not an image node linked into this video')
    expect(() => parseKeyframes([{ node: 'i-1', at: 2 }], ['i-1'])).toThrow('first keyframe opens the video')
    expect(() => parseKeyframes([{ node: 'i-1' }, { node: 'i-2', at: 'soon' }], ['i-1', 'i-2'])).toThrow('at must be seconds')
  })
})

describe('keyframe takes', () => {
  const video = (at: (number | undefined)[], duration = 10, voice?: ReelNode): [ReelNode, ReelNode[]] => {
    const frames = [still('a.png', 0), still('b.png', 1), still('c.png', 2)]
    const keyframes = keys(at).map((k, i) => ({ ...k, node: frames[i].id }))
    const settings = { ...defaultSettings('video'), mode: 'keyframes' as const, duration, resolution: '480p', quality: 'fast', keyframes }
    const sources = voice ? [...frames, voice] : frames
    return [canvas(node('video', { prompt: 'a heron over a lake', settings }), sources), frames]
  }

  const done = (): string[][] => [[media('k0.mp4')], [media('k1.mp4')], [media('k2.mp4')]]

  const planOf = async (at: (number | undefined)[], duration = 10, voice?: ReelNode) => {
    const [node] = video(at, duration, voice)
    const built = await buildGraph(node)
    await expectBuilt(built, node)
    expect(built.chain?.kind).toBe('keyframes')
    expect(built.chain?.steps).toBe(4)
    return built.chain!.data as Plan
  }

  it('plans first/last-frame takes, an anchored tail and the join', async () => {
    const plan = await planOf([undefined, 3.5, 7])
    expect(plan.width / plan.height).toBeGreaterThan(2)
    expect(plan.sound).toBeUndefined()
    const first = await keyframeStep(plan, 0, []) as { task: { kind: string; params: Record<string, unknown> } }
    expect(first.task.kind).toBe('video')
    expect(first.task.params.mode).toBe('flf')
    expect(first.task.params.images).toEqual([plan.frames[0], plan.frames[1]])
    expect(String(first.task.params.prompt)).toContain('ends exactly on the last frame')
    const second = await keyframeStep(plan, 1, done()) as { task: { params: Record<string, unknown> } }
    expect(second.task.params.images).toEqual([plan.frames[1], plan.frames[2]])
    const tail = await keyframeStep(plan, 2, done()) as { task: { params: Record<string, unknown> } }
    expect(tail.task.params.mode).toBe('i2v')
    expect(tail.task.params.images).toEqual([plan.frames[2]])
    const timeline = join(await keyframeStep(plan, 3, done()))
    expect(timeline.duration).toBe(10)
    expect(timeline.video.map((v) => v.offset)).toEqual([0, OVERLAP / 24, OVERLAP / 24])
    expect(timeline.audio).toEqual([])
    expect(timeline.video.every((v) => !v.muted)).toBe(true)
  })

  it('stops with a clear error when keyframes are too close', async () => {
    const [node] = video([undefined, 0.4, undefined])
    await expect(buildGraph(node)).rejects.toThrow('kf.gap')
  })

  describe('with a connected recording', () => {
    const voice = (seconds: number) => node('audio', { name: 'voice', outputs: [media('voice.flac', 0, 0, seconds)] }, 3)

    it('never feeds the recording to the takes: the model makes them, the join lays the track under them', async () => {
      const v = voice(10)
      const plan = await planOf([undefined, 3.5, 7], 10, v)
      expect(plan.sound).toEqual({ src: media('voice.flac', 0, 0, 10), duration: 10 })
      for (let i = 0; i < 3; i++) {
        const { task } = await keyframeStep(plan, i, done()) as { task: { params: Record<string, unknown>; post?: unknown } }
        expect(task.params.audios).toEqual([])
        expect(task.post).toBeUndefined()
        expect(String(task.params.prompt)).not.toContain(KEEP)
      }
    })

    it('starts each take where the joined video puts its first new frame', async () => {
      const plan = await planOf([undefined, 3.5, 7], 10, voice(10))
      const timeline = join(await keyframeStep(plan, 3, done()))
      for (let i = 1; i < 3; i++) {
        const begins = plan.spans.at[i] / 24
        // the joined video puts the take's first new frame here
        expect(timeline.video[i].start - timeline.video[i].offset).toBeCloseTo(begins - OVERLAP / 24)
      }
    })

    it('lays the recording over the joined video and mutes the takes it covers', async () => {
      const plan = await planOf([undefined, 3.5, 7], 10, voice(10))
      const timeline = join(await keyframeStep(plan, 3, done()))
      expect(timeline.audio).toEqual([{ src: media('voice.flac', 0, 0, 10), start: 0, duration: 10, offset: 0 }])
      expect(timeline.video.every((v) => v.muted)).toBe(true)
    })

    it('only mutes the takes a short recording still covers; the later takes keep their own sound', async () => {
      const plan = await planOf([undefined, 3.5, 7], 10, voice(3))
      expect(plan.sound).toEqual({ src: media('voice.flac', 0, 0, 3), duration: 3 })
      for (let i = 0; i < 3; i++) expect((await keyframeStep(plan, i, done()) as { task: { post?: unknown } }).task.post).toBeUndefined()
      const timeline = join(await keyframeStep(plan, 3, done()))
      expect(timeline.video.map((v) => !!v.muted)).toEqual([true, false, false])
      expect((timeline.audio[0] as { duration: number }).duration).toBe(3)
    })
  })
})
