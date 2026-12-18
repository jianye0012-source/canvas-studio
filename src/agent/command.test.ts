import { beforeEach, describe, expect, it } from 'vitest'

import { canvas, media, node } from '../__tests__/graph'
import { kindNode, nodeById, useReel } from '../canvas/store'
import { describe as describeNode } from './command'
import addNode from './commands/add_node'
import readText from './commands/read_text'
import updateNode from './commands/update_node'

beforeEach(() => useReel.setState({ nodes: [], edges: [] }))

describe('update_node settings', () => {
  it('merges video settings, maps the camera alias and keeps saved fields', () => {
    const video = canvas(node('video', { settings: { ratio: '16:9', quality: 'standard', resolution: '1K', count: 1, duration: 5, style: 'old' } as never }))
    updateNode({ id: video.id, settings: { duration: 10, quality: 'fast', camera: 'pushIn' } })
    expect(kindNode(video.id, 'video')!.data.settings).toEqual({ ratio: '16:9', quality: 'fast', resolution: '1K', count: 1, duration: 10, style: 'old', cameras: ['pushIn'] })
  })

  it('rejects keys the node kind does not have and lists the valid ones', () => {
    const video = canvas(node('video'))
    expect(() => updateNode({ id: video.id, settings: { duration: 8, voice: 'af_heart' } }))
      .toThrow('unknown video settings voice; valid keys: ratio, quality, resolution, count, duration, mode, cameras, effect, attachment, direction, seed, shots, keyframes, loras, camera')
    expect(kindNode(video.id, 'video')!.data.settings.duration).toBe(5)
    const image = canvas(node('image'))
    expect(() => updateNode({ id: image.id, settings: { duration: 8 } }))
      .toThrow('unknown image settings duration; valid keys: ratio, quality, resolution, count, background, direction, seed, steps, size, loras')
    const text = canvas(node('text'))
    expect(() => updateNode({ id: text.id, settings: { ratio: '1:1' } })).toThrow('unknown text settings ratio; valid keys: none')
  })

  it('normalizes the speech emotion', () => {
    const audio = canvas(node('audio', { model: 'cosyvoice' }))
    updateNode({ id: audio.id, settings: { emotion: 'happy', intensity: 0.5 } })
    expect(kindNode(audio.id, 'audio')!.data.settings).toMatchObject({ emotion: 'Happy', intensity: 0.5, duration: 30 })
  })
})

describe('video plans from the agent', () => {
  const still = (y: number) => node('image', { outputs: [media(`k${y}.png`)] }, y)

  it('sets a shot list and checks it against the model length and the count range', () => {
    const video = canvas(node('video', { model: 'minimax-h3' }))
    updateNode({ id: video.id, settings: { shots: [{ prompt: 'wide', duration: 3 }, { prompt: 'close', duration: 4 }], count: 3 } })
    expect(kindNode(video.id, 'video')!.data.settings).toMatchObject({ count: 3, shots: [{ prompt: 'wide', duration: 3 }, { prompt: 'close', duration: 4 }] })
    expect(() => updateNode({ id: video.id, settings: { count: 5 } })).toThrow('video count must be one of 1, 2, 3, 4')
    updateNode({ id: video.id, settings: { shots: null } })
    expect(kindNode(video.id, 'video')!.data.settings.shots).toBeUndefined()
  })

  it('needs linked pictures for keyframes and reports times that do not fit', () => {
    const [a, b] = [still(0), still(1)]
    const video = canvas(node('video', { model: 'minimax-h3' }), [a, b])
    updateNode({ id: video.id, settings: { mode: 'keyframes', duration: 6, keyframes: [{ node: b.id }, { node: a.id, at: 4, prompt: 'walks off' }] } })
    expect(kindNode(video.id, 'video')!.data.settings.keyframes).toEqual([{ node: b.id }, { node: a.id, at: 4, prompt: 'walks off' }])
    expect(kindNode(video.id, 'video')!.data.settings).toMatchObject({ ratio: 'auto', resolution: '720p', count: 1 })
    expect(() => updateNode({ id: video.id, settings: { duration: 30 } })).toThrow('kf.tail')
    expect(() => addNode({ kind: 'video', settings: { mode: 'keyframes', keyframes: [{ node: a.id }] } })).toThrow('not an image node linked into this video')
    const made = addNode({ kind: 'video', inputs: [a.id, b.id], settings: { mode: 'keyframes', duration: 8 } })
    expect(kindNode(made.id, 'video')!.data.settings.mode).toBe('keyframes')
    const lone = canvas(node('video', { model: 'minimax-h3' }), [still(2)])
    expect(() => updateNode({ id: lone.id, settings: { mode: 'keyframes' } })).toThrow('keyframes mode needs 2-8 image nodes')
  })
})

describe('add_node settings', () => {
  it('starts from the defaults of the new kind', () => {
    const { id } = addNode({ kind: 'video', x: 0, y: 0, settings: { duration: 8 } })
    expect(kindNode(id, 'video')!.data.settings).toEqual({ ratio: '16:9', quality: 'standard', resolution: '720p', count: 1, duration: 8 })
    const edit = addNode({ kind: 'edit', x: 0, y: 0, settings: { resolution: '720p' } })
    expect(nodeById(edit.id)!.data).toMatchObject({ op: { type: 'concat' }, settings: { resolution: '720p', duration: 5 } })
    expect(() => addNode({ kind: 'image', x: 0, y: 0, settings: { mode: 'text' } })).toThrow('unknown image settings mode')
  })
})

describe('add_node placement', () => {
  it('moves nodes the agent puts on top of each other apart and says where they went', () => {
    const made = [0, 400, 800].map((x) => addNode({ kind: 'image', x, y: 0 }))
    expect(made[0]).toMatchObject({ x: 0, y: 0 })
    expect(made[1].note).toContain('moved from (400, 0)')
    const xs = made.map((m) => m.x)
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual(622)
    expect(new Set(made.map((m) => m.y))).toEqual(new Set([0]))
  })

  it('puts a video made from a row of images under each image', () => {
    const images = [0, 1, 2].map((i) => addNode({ kind: 'image', x: i * 800, y: 0 }))
    const videos = images.map((img) => addNode({ kind: 'video', inputs: [img.id] }))
    videos.forEach((v, i) => expect(v).toMatchObject({ x: images[i].x, y: 410 }))
  })

  it('names the missing kind and the kinds it takes', () => {
    expect(() => addNode({})).toThrow('missing kind (one of text, image, video, audio, script, edit, look)')
    expect(() => addNode({ kind: 'photo' })).toThrow('kind must be one of')
  })
})

describe('read_text', () => {
  it('returns long text in parts and marks cut text with its length', () => {
    const long = canvas(node('text', { text: 'a'.repeat(6000) + 'b'.repeat(2500) }))
    expect(describeNode(long)).toMatchObject({ text: 'a'.repeat(2000), text_length: 8500 })
    expect(describeNode(node('text', { text: 'hi' })).text_length).toBeUndefined()
    expect(readText({ id: long.id })).toMatchObject({ length: 8500, offset: 0, text: 'a'.repeat(6000), next_offset: 6000 })
    const rest = readText({ id: long.id, offset: 6000 })
    expect(rest).toMatchObject({ offset: 6000, text: 'b'.repeat(2500) })
    expect(rest.next_offset).toBeUndefined()
    expect(readText({ id: long.id, offset: 99999 })).toMatchObject({ offset: 8500, text: '' })
  })
})
