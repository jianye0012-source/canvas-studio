import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { media } from '../../__tests__/graph'
import { serveReel } from '../../__tests__/reelApi'
import type { MediaAsset } from '../../library/assets'
import { AssetLibraryPick } from './AssetLibraryPick'

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })
const $$ = (sel: string) => [...document.querySelectorAll<HTMLButtonElement>(sel)]
const click = async (el: HTMLElement) => { await act(async () => el.click()); await settle() }
const names = () => $$('.cr-sc-grid button').map((b) => b.textContent)

const asset = (id: string, kind: 'image' | 'video' | 'audio', created: number, more: Partial<MediaAsset> = {}): MediaAsset =>
  ({ id, name: id, type: 'other', created, items: [{ type: kind, data: { outputs: [media(`${id}.${kind}`)] }, addedAt: 1 }], ...more })

afterEach(() => vi.mocked(fetch).mockReset())

describe('picking a picture from the asset library for a script asset', () => {
  it('browses folders, filters by type and hands over the first picture of the asset picked', async () => {
    const hall = asset('Hall', 'image', 3, { type: 'scene', folder: 'f1' })
    serveReel({
      folders: [{ id: 'f1', name: 'Sets', root: null, parent: null, scope: 'assets', created: 4 }],
      items: { 'media-assets': [asset('Fox', 'image', 5), asset('Wind', 'audio', 6), asset('Run', 'video', 7), hall] },
    })
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    const root = createRoot(document.body.appendChild(document.createElement('div')))
    const onPick = vi.fn<(a: MediaAsset, image: string) => void>()
    await act(async () => root.render(<AssetLibraryPick onPick={onPick} />))
    await settle()
    expect(names()).toEqual(['Fox', 'Sets'])
    await click($$('.cr-sc-grid button')[1])
    expect(names()).toEqual(['Hall'])
    expect($$('.cr-sc-crumbs button').map((b) => [b.textContent, b.disabled])).toEqual([['massets.library', false], ['Sets', true]])
    await click($$('.cr-sc-crumbs button')[0])
    await click($$('.cr-side-tabs button').find((b) => b.textContent === 'massets.type.scene')!)
    expect(names()).toEqual(['Hall'])
    await click($$('.cr-sc-grid button')[0])
    expect(onPick).toHaveBeenCalledWith(hall, media('Hall.image'))
    await click($$('.cr-side-tabs button').find((b) => b.textContent === 'massets.type.style')!)
    expect(document.querySelector('.cr-sc-none')?.textContent).toBe('shots.noLibrary')
    await act(async () => root.unmount())
  })
})
