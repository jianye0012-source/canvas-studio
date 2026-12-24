import { describe, expect, it } from 'vitest'

import { atCapacity, pickCandidate, pickSegments, pickVerdict, type Room } from './assetPick'
import type { AssetItem, MediaAsset } from './assets'

const item = (type: AssetItem['type'], src?: string): AssetItem => ({ type, data: src ? { outputs: [src] } : { text: 'hi' }, addedAt: 1 })
const asset = (id: string, ...items: AssetItem[]): MediaAsset => ({ id, name: id, type: 'other', items, created: 1 })

const room = (image: [number, number], video: [number, number] = [0, 0], audio: [number, number] = [0, 0]): Room => ({
  image: { used: image[0], limit: image[1] }, video: { used: video[0], limit: video[1] }, audio: { used: audio[0], limit: audio[1] },
})

const fox = asset('fox', item('image', '/fox.png'), item('video', '/run.mp4'))
const run = asset('run', item('video', '/run.mp4'))
const note = asset('note', item('text'), item('image', '/later.png'))

describe('which assets a generator can reference from the @ asset picker', () => {
  it('counts only the first item of an asset', () => {
    expect(pickCandidate(fox)).toEqual({ kind: 'image', src: '/fox.png' })
    expect(pickCandidate(note)).toBeNull()
  })

  it('refuses assets of a kind the model takes no reference of, and text assets', () => {
    expect(pickVerdict(run, [], room([0, 3]))).toBe('unsupported')
    expect(pickVerdict(note, [], room([0, 3]))).toBe('unsupported')
    expect(pickVerdict(fox, [], room([0, 3]))).toBe('ok')
  })

  it('stops at the room left after the references already linked and the assets already picked', () => {
    const a = asset('a', item('image', '/a.png'))
    expect(pickVerdict(fox, [a], room([1, 3]))).toBe('ok')
    expect(pickVerdict(fox, [a], room([2, 3]))).toBe('limit')
  })

  it('shows one counter per kind with room, red when every kind is full', () => {
    const segs = pickSegments([fox], room([1, 3], [0, 2]))
    expect(segs).toEqual([{ kind: 'image', selected: 1, max: 2 }, { kind: 'video', selected: 0, max: 2 }])
    expect(atCapacity(segs)).toBe(false)
    expect(atCapacity(pickSegments([fox], room([2, 3])))).toBe(true)
    expect(pickSegments([], { ...room([0, 0]), image: { used: 0, limit: Infinity } })).toEqual([])
  })
})
