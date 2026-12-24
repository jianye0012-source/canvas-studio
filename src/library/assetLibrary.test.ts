import { afterEach, describe, expect, it, vi } from 'vitest'

import { serveReel } from '../__tests__/reelApi'
import {
  addAssetFolder, addAssetTag, addDefaultFolders, canMoveFolder, canNest, folderPath, loadAssetLibrary, moveAssetFolder, removeAssetFolders, renameAssetFolder,
  setFolderIcon, subtreeDepth, subtreeOf, tagClash, tagLabel, tagList, useAssetLibrary, within,
} from './assetLibrary'
import { useAssets } from './assets'

afterEach(() => vi.mocked(fetch).mockReset())

describe('asset folders', () => {
  it('lists the folders of the asset library and adds new ones there, at most three deep', async () => {
    const reel = serveReel({ folders: [{ id: 'shots', name: 'Shots', root: null, parent: null, scope: 'assets' }] })
    await loadAssetLibrary()
    expect(reel.requests[0].path).toBe('/api/comfyreel/folders?scope=assets')
    const wide = await addAssetFolder('Wide', 'shots')
    const close = await addAssetFolder('Close', wide)
    expect(reel.requests.find((r) => r.method === 'POST')!.body).toEqual({ scope: 'assets', name: 'Wide', root: null, parent: 'shots' })
    expect(folderPath(close).map((f) => f.name)).toEqual(['Shots', 'Wide', 'Close'])
    expect([canNest(undefined), canNest('shots'), canNest(wide), canNest(close)]).toEqual([true, true, true, false])
    await expect(addAssetFolder('Too deep', close)).rejects.toThrow('folders nest at most 3 levels')
    expect(useAssetLibrary.getState().folders).toHaveLength(3)
  })

  it('makes the five default categories at the top', async () => {
    serveReel()
    await loadAssetLibrary()
    await addDefaultFolders()
    expect(useAssetLibrary.getState().folders.map((f) => [f.name, f.parent])).toEqual(
      ['character', 'scene', 'prop', 'style', 'audio'].map((x) => [`massets.type.${x}`, undefined]),
    )
  })

  it('renames, sets an icon and moves folders only where they still nest at most three deep', async () => {
    const reel = serveReel()
    await loadAssetLibrary()
    const a = await addAssetFolder('A')
    const b = await addAssetFolder('B', a)
    const c = await addAssetFolder('C', b)
    const d = await addAssetFolder('D')
    const e = await addAssetFolder('E', d)
    await renameAssetFolder(a, 'Apes')
    await setFolderIcon(a, 'popcorn')
    expect(useAssetLibrary.getState().folders[0]).toMatchObject({ name: 'Apes', cover: 'popcorn' })
    await setFolderIcon(a, null)
    expect(reel.requests.at(-1)!.body).toEqual({ cover: null })
    expect([subtreeDepth(a), subtreeDepth(c), subtreeDepth(d)]).toEqual([3, 1, 2])
    expect([within(c, a), within(a, c), within(undefined, a)]).toEqual([true, false, false])
    expect([canMoveFolder(d, a), canMoveFolder(d, undefined), canMoveFolder(e, b), canMoveFolder(e, c), canMoveFolder(a, c)]).toEqual([true, true, true, false, false])
    await expect(moveAssetFolder(a, c)).rejects.toThrow(`cannot move ${a} into ${c}`)
    await moveAssetFolder(e, b)
    expect(folderPath(e).map((f) => f.name)).toEqual(['Apes', 'B', 'E'])
    expect(subtreeOf(a)).toEqual([a, b, c, e])
  })

  it('deletes a folder with the folders and assets in it', async () => {
    serveReel({ items: { 'media-assets': [{ id: 'in', name: 'In', folder: 'f2' }, { id: 'out', name: 'Out' }] } })
    await loadAssetLibrary()
    const a = await addAssetFolder('A')
    await addAssetFolder('B', a)
    const c = await addAssetFolder('C')
    await removeAssetFolders([a])
    expect(useAssetLibrary.getState().folders.map((f) => f.id)).toEqual([c])
    expect(useAssets.getState().assets.map((x) => x.id)).toEqual(['out'])
  })
})

describe('asset tags', () => {
  it('puts the default tags named after the types before the user\'s own', async () => {
    serveReel()
    useAssetLibrary.setState({ tags: ['mine'] })
    expect(tagList()).toEqual(['character', 'scene', 'prop', 'style', 'audio', 'other', 'mine'])
    expect([tagLabel('prop'), tagLabel('mine')]).toEqual(['massets.type.prop', 'mine'])
    expect([tagClash('mine'), tagClash('massets.type.scene'), tagClash('style'), tagClash('new')]).toEqual(['mine', 'scene', 'style', undefined])
    await addAssetTag('new')
    expect(useAssetLibrary.getState().tags).toEqual(['mine', 'new'])
  })
})
