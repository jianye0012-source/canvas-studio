import { afterEach, describe, expect, it, vi } from 'vitest'

import { media, node } from '../__tests__/graph'
import { serveReel } from '../__tests__/reelApi'
import {
  addAssets, assetLook, assetMedia, assetPrompt, assetReady, assetText, importSubjects, loadAssets, canCreateSubject, canSaveAsset, draftOf, matchesAsset, mediaDraft, moveAssets, removeAssets,
  renameAsset, retagAssets, subjectPrefill, tagAssets, typeOfTags, updateAssets, useAssets, type MediaAsset,
} from './assets'

afterEach(() => vi.mocked(fetch).mockReset())

const job = { id: 'p1', started: 1, result: '' }

describe('which nodes can become assets', () => {
  it('takes media with an output, text with words and every script', () => {
    const ready = [
      node('image', { outputs: [media('a.png')] }), node('video', { outputs: [media('a.mp4')] }), node('audio', { outputs: [media('a.mp3')] }),
      node('text', { text: 'snow' }), node('script'),
    ]
    const not = [node('image'), node('audio', { outputs: [' '] }), node('text', { text: '  ' }), node('group'), node('memo'), node('director3d')]
    expect(ready.map(assetReady)).toEqual([true, true, true, true, true])
    expect(not.map(assetReady)).toEqual([false, false, false, false, false, false])
  })

  it('lets the menu save media and text that are not running, and make subjects of pictures and clips', () => {
    const image = node('image', { outputs: [media('a.png')] })
    const audio = node('audio', { outputs: [media('a.mp3')] })
    const text = node('text', { text: 'snow' })
    expect([image, audio, text, node('script')].map(canSaveAsset)).toEqual([true, true, true, false])
    expect([image, node('video', { outputs: [media('a.mp4')] }), audio, text].map(canCreateSubject)).toEqual([true, true, false, false])
    const busy = node('image', { outputs: [media('a.png')], job })
    expect([canSaveAsset(busy), canCreateSubject(busy)]).toEqual([false, false])
  })
})

describe('asset drafts', () => {
  it('keeps the node data without its run state, with the shown picture as cover', () => {
    const n = node('image', { name: 'Fox', outputs: [media('a.png'), media('b.png')], current: 1, prompt: 'a fox', error: 'boom', failedJob: 'p0', errorDetail: 'x', retryOn: ['m'], genKey: 'k' })
    const d = draftOf(n)
    expect(d).toMatchObject({ key: n.id, name: 'Fox', cover: media('b.png'), item: { type: 'image' } })
    expect(d.item.data).toMatchObject({ name: 'Fox', prompt: 'a fox', outputs: [media('a.png'), media('b.png')], current: 1, genKey: 'k' })
    for (const k of ['job', 'error', 'failedJob', 'errorDetail', 'retryOn']) expect(d.item.data).not.toHaveProperty(k)
  })

  it('names an unnamed node after its kind and gives audio and text no cover', () => {
    expect(draftOf(node('audio', { name: '', outputs: [media('a.mp3')] }))).toMatchObject({ name: 'massets.default.audio', cover: undefined })
    expect(draftOf(node('text', { name: '', text: 'hi' }))).toMatchObject({ name: 'massets.default.text', cover: undefined })
    expect(draftOf(node('video', { name: 'x'.repeat(60), outputs: [media('a.mp4')] })).name).toHaveLength(50)
    expect(mediaDraft('k', 'video', '/v.mp4', 'Run')).toMatchObject({ name: 'Run', cover: '/v.mp4', item: { type: 'video', data: { name: 'Run', outputs: ['/v.mp4'] } } })
    expect(mediaDraft('k', 'audio', '/a.mp3', '').cover).toBeUndefined()
  })

  it('prefills a subject with up to four pictures, the shown one first, or the shown clip', () => {
    const outputs = ['a', 'b', 'c', 'd', 'e'].map((x) => media(`${x}.png`))
    expect(subjectPrefill(node('image', { outputs, current: 2 }))).toEqual({ images: [outputs[2], outputs[0], outputs[1], outputs[3]] })
    expect(subjectPrefill(node('video', { outputs: [media('a.mp4'), media('b.mp4')], current: 1 }))).toEqual({ video: media('b.mp4') })
  })

  it('takes the type from the first default tag picked', () => {
    expect(typeOfTags(['mine', 'style', 'character'], 'other')).toBe('character')
    expect(typeOfTags(['mine'], 'audio')).toBe('audio')
  })
})

describe('asset store', () => {
  it('adds every save as a new asset, newest first, and edits and removes them', async () => {
    const reel = serveReel({ items: { 'media-assets': [{ id: 'old', name: 'Old', type: 'other', items: [], created: 1 }] } })
    await loadAssets()
    expect(useAssets.getState().assets.map((x) => x.name)).toEqual(['Old'])
    const part = { name: 'Fox', type: 'other' as const, items: [draftOf(node('image', { outputs: [media('a.png')] })).item] }
    const [a] = await addAssets([part])
    const [b] = await addAssets([{ ...part, folder: 'f1', tags: ['character'] }])
    expect(useAssets.getState().assets.map((x) => x.id)).toEqual([b, a, 'old'])
    expect(reel.items['media-assets'].map((x) => [x.name, x.folder])).toEqual([['Fox', 'f1'], ['Fox', undefined], ['Old', undefined]])
    await updateAssets([a], (x) => ({ ...x, name: 'Renamed' }))
    await removeAssets(['old'])
    expect(reel.items['media-assets'].map((x) => x.name)).toEqual(['Fox', 'Renamed'])
  })

  it('renames, moves, tags and retags assets', async () => {
    const reel = serveReel({ items: { 'media-assets': [
      { id: 'a', name: 'A', type: 'other', folder: 'f1', tags: ['mine'], items: [], created: 1 },
      { id: 'b', name: 'B', type: 'audio', items: [], created: 2 },
    ] } })
    await loadAssets()
    await renameAsset('a', 'x'.repeat(60))
    await moveAssets(['a'], undefined)
    await moveAssets(['b'], 'f2')
    await tagAssets(['a', 'b'], 'scene', true)
    await tagAssets(['a'], 'mine', false)
    const row = (id: string) => reel.items['media-assets'].find((x) => x.id === id)!
    expect(row('a')).toMatchObject({ name: 'x'.repeat(50), tags: ['scene'], type: 'other' })
    expect(row('a')).not.toHaveProperty('folder')
    expect(row('b')).toMatchObject({ folder: 'f2', tags: ['scene'] })
    await tagAssets(['b'], 'scene', false)
    expect(row('b')).not.toHaveProperty('tags')
    await retagAssets(['a', 'b'], 'character')
    await retagAssets(['b'], 'mine')
    expect([row('a').tags, row('a').type, row('b').tags, row('b').type]).toEqual([['character'], 'character', ['mine'], 'character'])
  })
})

describe('reading an asset', () => {
  const asset = (items: MediaAsset['items'], cover?: string): MediaAsset => ({ id: 'a', name: 'Fox', type: 'other', cover, items, created: 1 })
  const item = (type: MediaAsset['items'][number]['type'], data: MediaAsset['items'][number]['data']) => ({ type, data, addedAt: 1 })

  it('looks like its first item, or its cover', () => {
    expect(assetLook(asset([item('audio', { outputs: ['/a.mp3'] })]))).toBe('audio')
    expect(assetLook(asset([item('text', { text: 'hi' })]))).toBe('text')
    expect(assetLook(asset([item('script', {})]))).toBe('script')
    expect(assetLook(asset([item('video', { outputs: ['/v.mp4'] })], '/v.mp4'))).toBe('video')
    expect(assetLook(asset([item('image', { outputs: ['/i.png'] })], '/i.png'))).toBe('image')
    expect(assetLook(asset([item('image', { outputs: ['/i.png'] })]))).toBe('none')
  })

  it('gives its shown media, its prompt and its text', () => {
    const a = asset([item('image', { outputs: ['/a.png', '/b.png'], current: 1, prompt: ' a fox ' }), item('text', { text: 'snow' }), item('audio', { outputs: [] })])
    expect(assetMedia(a)).toEqual([{ kind: 'image', src: '/b.png' }])
    expect(assetPrompt(a)).toBe('a fox')
    expect(assetText(a)).toBe('snow')
  })

  it('matches a name and any of the tags picked', () => {
    const a = { ...asset([]), tags: ['scene', 'mine'] }
    expect([matchesAsset(a, 'fo', []), matchesAsset(a, 'FOX', ['other', 'mine']), matchesAsset(a, 'cat', []), matchesAsset(a, '', ['style'])]).toEqual([true, true, false, false])
  })
})

describe('subjects turned into assets', () => {
  it('sends the folder names of the kinds and the names of the default tags in the language shown', async () => {
    const reel = serveReel()
    await importSubjects()
    const type = (x: string) => [x, `massets.type.${x}`]
    expect(reel.requests).toEqual([{
      method: 'POST',
      path: '/api/comfyreel/media-assets/import-subjects',
      body: {
        folders: { ...Object.fromEntries(['character', 'scene', 'prop', 'other'].map(type)), effect: 'library.kind.effect' },
        tags: Object.fromEntries(['character', 'scene', 'prop', 'style', 'audio', 'other'].map(type)),
      },
    }])
  })
})
