import { describe, expect, it } from 'vitest'

import {
  compact, cutAt, dbToGain, detachAudio, emptyTimeline, fadesOf, heardUntil, mainClips, MIN_CLIP, MIN_TOTAL, moveClip, normalizeTracks,
  patchClip, removeClips, setSpeed, setTransition, split, syncSources, topVideoAt, trimEdge, type Source, type Timeline,
} from './model'

const video = (id: string, duration: number, width = 1280, height = 720): Source => ({ id, kind: 'video', duration, width, height })
const audio = (id: string, duration: number): Source => ({ id, kind: 'audio', duration, width: 0, height: 0 })

const make = (sources: Source[]) => syncSources(emptyTimeline(), sources)
const clipOf = (tl: Timeline, source: string) => tl.clips.find((c) => c.sourceNodeId === source)!

describe('emptyTimeline', () => {
  it('starts with one empty video track and the minimum length', () => {
    const tl = emptyTimeline()
    expect(tl.videoTrackCount).toBe(1)
    expect(tl.clips).toEqual([])
    expect(tl.totalDuration).toBe(MIN_TOTAL)
  })
})

describe('dbToGain', () => {
  it('maps undefined and 0 dB to unity', () => {
    expect(dbToGain(undefined)).toBe(1)
    expect(dbToGain(0)).toBe(1)
  })

  it('silences at -60 dB and below', () => {
    expect(dbToGain(-60)).toBe(0)
    expect(dbToGain(-90)).toBe(0)
  })

  it('doubles amplitude at about +6 dB', () => {
    expect(dbToGain(6)).toBeCloseTo(1.995, 3)
  })
})

describe('syncSources', () => {
  it('puts a video connected while the editor is open in front of the clip under the playhead', () => {
    const tl = syncSources(make([video('a', 4), video('b', 6)]), [video('a', 4), video('b', 6), video('c', 2), video('d', 3)], 5)
    expect(mainClips(tl).map((c) => [c.sourceNodeId, c.startTime])).toEqual([['a', 0], ['c', 4], ['d', 6], ['b', 9]])
  })

  it('adds it at the end when the playhead is past the last clip', () => {
    const tl = syncSources(make([video('a', 4)]), [video('a', 4), video('c', 2)], 4)
    expect(mainClips(tl).map((c) => c.sourceNodeId)).toEqual(['a', 'c'])
  })

  it('appends video sources back to back on the main track', () => {
    const tl = make([video('a', 4), video('b', 6)])
    expect(mainClips(tl).map((c) => [c.sourceNodeId, c.startTime, c.duration])).toEqual([['a', 0, 4], ['b', 4, 6]])
  })

  it('puts audio on the first audio track below the video tracks', () => {
    const tl = make([video('a', 4), audio('m', 10), audio('n', 3)])
    expect(clipOf(tl, 'm')).toMatchObject({ zIndex: 1, startTime: 0, decibel: 0 })
    expect(clipOf(tl, 'n').startTime).toBe(10)
  })

  it('drops clips whose source disappeared', () => {
    const tl = syncSources(make([video('a', 4), video('b', 6)]), [video('b', 6)])
    expect(tl.clips.map((c) => c.sourceNodeId)).toEqual(['b'])
    expect(tl.videoSourceNodeIds).toEqual(['b'])
    expect(clipOf(tl, 'b').startTime).toBe(0)
  })

  it('ignores sources without a duration', () => {
    expect(make([video('a', 0)]).clips).toEqual([])
  })

  it('refits a clip when its source gets shorter', () => {
    const tl = syncSources(make([video('a', 10)]), [video('a', 3)])
    expect(clipOf(tl, 'a')).toMatchObject({ duration: 3, sourceDuration: 3 })
  })

  it('grows the total duration past the minimum', () => {
    expect(make([video('a', 50), video('b', 30)]).totalDuration).toBe(80)
  })
})

describe('split', () => {
  it('cuts a clip into two consecutive parts', () => {
    const tl = make([video('a', 10)])
    const next = split(tl, tl.clips[0].id, 4)
    const [a, b] = mainClips(next)
    expect([a.startTime, a.duration, a.sourceOffset]).toEqual([0, 4, 0])
    expect([b.startTime, b.duration, b.sourceOffset]).toEqual([4, 6, 4])
    expect(a.id).not.toBe(b.id)
  })

  it('refuses to leave a part shorter than the minimum clip', () => {
    const tl = make([video('a', 10)])
    expect(split(tl, tl.clips[0].id, MIN_CLIP / 2)).toBe(tl)
    expect(split(tl, tl.clips[0].id, 10 - MIN_CLIP / 2)).toBe(tl)
  })

  it('accounts for speed in the source offset', () => {
    const base = make([video('a', 10)])
    const tl = setSpeed(base, base.clips[0].id, 2)
    const id = tl.clips[0].id
    const [, b] = mainClips(split(tl, id, 2))
    expect(b.sourceOffset).toBe(4)
  })
})

describe('cutAt', () => {
  it('keeps the right part when cutting on the left', () => {
    const tl = make([video('a', 10)])
    const [c] = mainClips(cutAt(tl, tl.clips[0].id, 3, 'left'))
    expect([c.startTime, c.duration, c.sourceOffset]).toEqual([0, 7, 3])
  })

  it('keeps the left part when cutting on the right', () => {
    const tl = make([video('a', 10)])
    const [c] = mainClips(cutAt(tl, tl.clips[0].id, 3, 'right'))
    expect([c.startTime, c.duration, c.sourceOffset]).toEqual([0, 3, 0])
  })

  it('ignores a cut outside the clip', () => {
    const tl = make([video('a', 10)])
    expect(cutAt(tl, tl.clips[0].id, 12, 'right')).toBe(tl)
  })
})

describe('trimEdge', () => {
  it('extends the right edge no further than the source', () => {
    const base = make([video('a', 10)])
    const tl = cutAt(base, base.clips[0].id, 4, 'right')
    const id = tl.clips[0].id
    expect(tl.clips[0].duration).toBe(4)
    expect(trimEdge(tl, id, 'right', 20).clips[0].duration).toBe(10)
  })

  it('pushes later clips on the same track when the right edge moves', () => {
    const tl = make([video('a', 10), video('b', 5)])
    const next = trimEdge(tl, clipOf(tl, 'a').id, 'right', 6)
    expect(clipOf(next, 'b').startTime).toBe(6)
  })

  it('never trims below the minimum clip length', () => {
    const tl = make([video('a', 10)])
    expect(trimEdge(tl, tl.clips[0].id, 'right', 0).clips[0].duration).toBe(MIN_CLIP)
  })

  it('moves the source offset when trimming the left edge', () => {
    const tl = make([video('a', 10)])
    const c = trimEdge(tl, tl.clips[0].id, 'left', 2).clips[0]
    expect([c.startTime, c.duration, c.sourceOffset]).toEqual([0, 8, 2])
  })
})

describe('setSpeed', () => {
  it('halves the duration at double speed and shifts the next clip', () => {
    const tl = make([video('a', 10), video('b', 5)])
    const next = setSpeed(tl, clipOf(tl, 'a').id, 2)
    expect(clipOf(next, 'a')).toMatchObject({ speed: 2, duration: 5 })
    expect(clipOf(next, 'b').startTime).toBe(5)
  })

  it('clears the speed field at 1x', () => {
    const tl = make([video('a', 10)])
    const fast = setSpeed(tl, tl.clips[0].id, 2)
    expect(setSpeed(fast, fast.clips[0].id, 1).clips[0]).toMatchObject({ speed: undefined, duration: 10 })
  })

  it('caps the speed so the clip keeps the minimum length', () => {
    const tl = make([video('a', 2)])
    expect(setSpeed(tl, tl.clips[0].id, 100).clips[0].duration).toBe(MIN_CLIP)
  })
})

describe('moveClip', () => {
  it('reorders main track clips by drop position', () => {
    const tl = make([video('a', 4), video('b', 4), video('c', 4)])
    const next = moveClip(tl, clipOf(tl, 'c').id, -1, { zIndex: 0 })
    expect(mainClips(next).map((c) => c.sourceNodeId)).toEqual(['c', 'a', 'b'])
    expect(mainClips(next).map((c) => c.startTime)).toEqual([0, 4, 8])
  })

  it('keeps the last main track clip in place', () => {
    const tl = make([video('a', 4)])
    expect(moveClip(tl, tl.clips[0].id, 0, { zIndex: 0, insertTrack: true })).toBe(tl)
  })

  it('moves a clip to a new overlay track above the main track', () => {
    const tl = make([video('a', 4), video('b', 4)])
    const next = moveClip(tl, clipOf(tl, 'b').id, 1, { zIndex: 0, insertTrack: true })
    expect(next.videoTrackCount).toBe(2)
    expect(clipOf(next, 'b')).toMatchObject({ zIndex: 0, startTime: 1 })
    expect(clipOf(next, 'a')).toMatchObject({ zIndex: 1, startTime: 0 })
  })

  it('opens a new audio track above another one', () => {
    const base = make([video('v', 10), audio('x', 4), audio('y', 4)])
    const v = base.videoTrackCount
    expect([clipOf(base, 'x').zIndex, clipOf(base, 'y').zIndex]).toEqual([v, v])
    const next = moveClip(base, clipOf(base, 'y').id, 0, { zIndex: v, insertTrack: true })
    expect([clipOf(next, 'y').zIndex, clipOf(next, 'x').zIndex]).toEqual([v, v + 1])
    const below = moveClip(base, clipOf(base, 'y').id, 0, { zIndex: v + 1, insertTrack: true })
    expect([clipOf(below, 'x').zIndex, clipOf(below, 'y').zIndex]).toEqual([v, v + 1])
  })
})

describe('normalizeTracks', () => {
  it('drops empty overlay tracks and keeps the main track last', () => {
    const tl: Timeline = { ...make([video('a', 4)]), videoTrackCount: 3 }
    const moved = { ...tl, clips: tl.clips.map((c) => ({ ...c, zIndex: 2 })) }
    const next = normalizeTracks(moved)
    expect(next.videoTrackCount).toBe(1)
    expect(next.clips[0].zIndex).toBe(0)
    expect(next.videoTrackHiddenPerTrack).toHaveLength(1)
  })
})

describe('compact', () => {
  it('closes gaps on the main track and shifts linked audio', () => {
    const start = make([video('a', 4)])
    const base = detachAudio(start, start.clips[0].id)
    const v = base.clips.find((c) => c.type === 'video')!
    const shifted = { ...base, clips: base.clips.map((c) => ({ ...c, startTime: c.startTime + 3 })) }
    const next = compact(shifted)
    expect(next.clips.find((c) => c.id === v.id)!.startTime).toBe(0)
    expect(next.clips.find((c) => c.type === 'audio')!.startTime).toBe(0)
  })

  it('clamps transitions to twice the shorter neighbour', () => {
    const tl = make([video('a', 1), video('b', 4)])
    const next = setTransition(tl, [clipOf(tl, 'b').id], { type: 'fade', duration: 8 })
    expect(clipOf(next, 'b').transitionIn?.duration).toBe(2)
  })
})

describe('setTransition', () => {
  it('never puts a transition on the first clip', () => {
    const tl = make([video('a', 4), video('b', 4)])
    const next = setTransition(tl, tl.clips.map((c) => c.id), { type: 'dissolve', duration: 1 })
    expect(clipOf(next, 'a').transitionIn).toBeUndefined()
    expect(clipOf(next, 'b').transitionIn).toEqual({ type: 'dissolve', duration: 1 })
  })
})

describe('audio fades', () => {
  const cut = (length = 10) => {
    const tl = make([video('v', length), audio('m', 30)])
    return patchClip(tl, clipOf(tl, 'm').id, { fadeIn: 2, fadeOut: 3 })
  }

  it('end with the picture when the music is longer', () => {
    const tl = cut()
    expect(fadesOf(tl, clipOf(tl, 'm'))).toEqual([2, 3])
    expect(heardUntil(tl, clipOf(tl, 'm'))).toBe(10)
    expect(fadesOf(cut(1), clipOf(tl, 'm'))).toEqual([1, 1])
  })

  it('stay at the outer ends of a clip that is split', () => {
    const tl = cut()
    const [a, b] = split(tl, clipOf(tl, 'm').id, 5).clips.filter((c) => c.type === 'audio')
    expect([a.fadeIn, a.fadeOut, b.fadeIn, b.fadeOut]).toEqual([2, undefined, undefined, 3])
  })
})

describe('fadesOf', () => {
  it('returns half of the incoming and outgoing transitions', () => {
    const tl = setTransition(make([video('a', 4), video('b', 4)]), [], undefined)
    const next = setTransition(tl, [clipOf(tl, 'b').id], { type: 'fade', duration: 1 })
    expect(fadesOf(next, clipOf(next, 'a'))).toEqual([0, 0.5])
    expect(fadesOf(next, clipOf(next, 'b'))).toEqual([0.5, 0])
  })
})

describe('detachAudio', () => {
  it('mutes the video and adds a linked audio clip', () => {
    const tl = make([video('a', 4)])
    const next = detachAudio(tl, tl.clips[0].id)
    const a = next.clips.find((c) => c.type === 'audio')!
    expect(next.clips.find((c) => c.type === 'video')!.embedAudioMuted).toBe(true)
    expect(a).toMatchObject({ linkedVideoClipId: tl.clips[0].id, zIndex: 1, width: 0, decibel: 0 })
  })

  it('does nothing twice', () => {
    const tl = make([video('a', 4)])
    const once = detachAudio(tl, tl.clips[0].id)
    expect(detachAudio(once, tl.clips[0].id)).toBe(once)
  })
})

describe('removeClips', () => {
  it('keeps at least one main track clip', () => {
    const tl = make([video('a', 4), video('b', 4)])
    const next = removeClips(tl, tl.clips.map((c) => c.id))
    expect(mainClips(next).map((c) => c.sourceNodeId)).toEqual(['a'])
  })

  it('unlinks audio from a removed video', () => {
    const base = make([video('a', 4), video('b', 4)])
    const tl = detachAudio(base, clipOf(base, 'a').id)
    const next = removeClips(tl, [clipOf(tl, 'a').id])
    expect(next.clips.find((c) => c.type === 'audio')!.linkedVideoClipId).toBeUndefined()
  })
})

describe('topVideoAt', () => {
  it('picks the clip on the highest visible track', () => {
    const base = make([video('a', 4), video('b', 4)])
    const over = moveClip(base, clipOf(base, 'b').id, 0, { zIndex: 0, insertTrack: true })
    expect(topVideoAt(over, 1)?.sourceNodeId).toBe('b')
    expect(topVideoAt({ ...over, videoTrackHiddenPerTrack: [true, false] }, 1)?.sourceNodeId).toBe('a')
  })

  it('returns nothing past the end', () => {
    expect(topVideoAt(make([video('a', 4)]), 4)).toBeUndefined()
  })
})
