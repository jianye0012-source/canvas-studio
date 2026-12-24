import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

const picked = vi.hoisted(() => ({ files: [] as File[] }))
vi.mock('../../ui/files', async (real) => ({ ...await real<typeof import('../../ui/files')>(), chooseFiles: async () => picked.files }))
vi.mock('../../platform/gateway/api', async (real) => ({ ...await real<typeof import('../../platform/gateway/api')>(), uploadFile: async (_: Blob, name: string) => `/view/${name}` }))

import { media, node } from '../../__tests__/graph'
import { serveReel } from '../../__tests__/reelApi'
import { draftOf, type Draft } from '../assets'
import { SaveAssetDialog } from './SaveAssetDialog'

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })
const $ = <T extends Element = HTMLButtonElement>(sel: string) => document.querySelector<T>(sel)!
const $$ = <T extends Element = HTMLButtonElement>(sel: string) => [...document.querySelectorAll<T>(sel)]
const click = async (el: HTMLElement) => { await act(async () => el.click()); await settle() }

async function show(drafts: Draft[]) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const root = createRoot(document.body.appendChild(document.createElement('div')))
  const onClose = vi.fn<() => void>()
  await act(async () => root.render(<SaveAssetDialog drafts={drafts} onClose={onClose} />))
  await settle()
  return { onClose, unmount: () => act(async () => root.unmount()) }
}

afterEach(() => vi.mocked(fetch).mockReset())

describe('SaveAssetDialog', () => {
  it('saves several nodes at once, each with its own name, in the folder and with the tags picked', async () => {
    const reel = serveReel({ folders: [{ id: 'shots', name: 'Shots', root: null, parent: null, scope: 'assets' }] })
    const drafts = [node('image', { name: 'Fox', outputs: [media('a.png')] }), node('audio', { name: 'Wind', outputs: [media('a.mp3')] }), node('text', { name: 'Note', text: 'snow' })].map(draftOf)
    const dialog = await show(drafts)
    expect($('.cr-save-asset header').textContent).toBe('massets.saveTitle')
    expect($$('.cr-asset-rename').map((b) => b.textContent)).toEqual(['Fox', 'Wind', 'Note'])
    expect($('.cr-asset-name input')).toBeNull()
    await click($$('.cr-asset-rename')[1])
    const input = $<HTMLInputElement>('.cr-asset-rename-input')
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Breeze')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    await click($$('.cr-asset-select')[0])
    await click($$('.cr-asset-folder-name').find((b) => b.textContent === 'Shots')!)
    expect($$('.cr-asset-select')[0].textContent).toBe('massets.rootFolder / Shots')
    await click($$('.cr-asset-select')[1])
    await click($$('.cr-asset-tag').find((b) => b.textContent === 'massets.type.scene')!)
    await click($('.cr-save-asset .is-primary'))
    expect(reel.items['media-assets'].map((a) => [a.name, a.type, a.folder, a.tags, a.items[0].type])).toEqual([
      ['Fox', 'scene', 'shots', ['scene'], 'image'], ['Breeze', 'scene', 'shots', ['scene'], 'audio'], ['Note', 'scene', 'shots', ['scene'], 'text'],
    ])
    expect(dialog.onClose).toHaveBeenCalled()
    await dialog.unmount()
  })

  it('types a single sound as audio and needs a name', async () => {
    const reel = serveReel()
    const dialog = await show([draftOf(node('audio', { name: '', outputs: [media('a.mp3')] }))])
    const input = $<HTMLInputElement>('.cr-asset-name input')
    expect(input.value).toBe('massets.default.audio')
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '  ')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect($('.cr-save-asset .is-primary').disabled).toBe(true)
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Wind')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await click($('.cr-save-asset .is-primary'))
    expect(reel.items['media-assets']).toMatchObject([{ name: 'Wind', type: 'audio', items: [{ type: 'audio' }] }])
    expect(reel.items['media-assets'][0].cover).toBeUndefined()
    await dialog.unmount()
  })

  it('becomes an upload form with nothing to save and makes one asset per file it accepts', async () => {
    const reel = serveReel()
    picked.files = [
      new File(['x'], 'fox.png', { type: 'image/png' }), new File(['x'], 'run.mp4', { type: 'video/mp4' }),
      new File(['x'], 'doc.pdf', { type: 'application/pdf' }), new File([new Uint8Array(21 * 1024 * 1024)], 'big.wav', { type: 'audio/wav' }),
    ]
    const dialog = await show([])
    expect($('.cr-save-asset header').textContent).toBe('massets.uploadTitle')
    expect($('.cr-save-asset .is-primary').disabled).toBe(true)
    await click($('.cr-asset-add'))
    expect($$('.cr-asset-upload p').map((p) => p.textContent)).toEqual(['fox.png', 'run.mp4'])
    expect($('.cr-asset-name input')).toBeNull()
    await click($('.cr-save-asset .is-primary'))
    expect(reel.items['media-assets'].map((a) => [a.name, a.type, a.cover, a.items[0]])).toEqual([
      ['fox', 'other', '/view/fox.png', expect.objectContaining({ type: 'image', data: { name: 'fox', outputs: ['/view/fox.png'] } })],
      ['run', 'other', '/view/run.mp4', expect.objectContaining({ type: 'video', data: { name: 'run', outputs: ['/view/run.mp4'] } })],
    ])
    await dialog.unmount()
  })
})
