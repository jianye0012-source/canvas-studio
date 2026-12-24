import { describe, expect, it } from 'vitest'

import type { AssetFolder } from './assetLibrary'
import type { MediaAsset } from './assets'
import { assetsUnder, checkOf, entriesIn, groupNameOf, pickMore, PICK_MAX, placeOf, topFolders } from './assetTree'

const folder = (id: string, created: number, parent?: string): AssetFolder => ({ id, name: id.toUpperCase(), parent, created })
const asset = (id: string, created: number, folder?: string): MediaAsset => ({ id, name: id, type: 'other', folder, items: [], created })

const folders = [folder('a', 1), folder('b', 5, 'a'), folder('c', 9)]
const assets = [asset('x', 2), asset('y', 7, 'a'), asset('z', 3, 'b'), asset('lost', 8, 'gone'), asset('w', 4, 'c')]

describe('asset tree', () => {
  it('lists folders and assets of one level together, newest first; an asset of a missing folder sits at the top', () => {
    expect(entriesIn(undefined, assets, folders).map((e) => (e.asset ?? e.folder).id)).toEqual(['c', 'lost', 'x', 'a'])
    expect(entriesIn('a', assets, folders).map((e) => (e.asset ?? e.folder).id)).toEqual(['y', 'b'])
    expect([placeOf(assets[3], folders), placeOf(assets[2], folders)]).toEqual([undefined, 'b'])
  })

  it('finds every asset under a folder and how much of it is picked', () => {
    expect(assetsUnder('a', assets, folders).map((x) => x.id)).toEqual(['y', 'z'])
    expect([checkOf('a', [], assets, folders), checkOf('a', ['z'], assets, folders), checkOf('a', ['y', 'z'], assets, folders)]).toEqual(['none', 'some', 'checked'])
    expect(checkOf('b', ['b'], [], folders)).toBe('none')
    expect(topFolders(['b', 'a', 'c'], folders)).toEqual(['a', 'c'])
  })

  it('picks at most 300 at once', () => {
    const many = Array.from({ length: PICK_MAX + 5 }, (_, i) => `m${i}`)
    expect(pickMore(['m0'], ['m0', 'm1'])).toEqual({ picked: ['m0', 'm1'], over: false })
    const full = pickMore([], many)
    expect([full.picked.length, full.over]).toEqual([PICK_MAX, true])
  })

  it('names the group after a whole folder that is the whole pick, else the default name, and makes none without a whole folder', () => {
    expect(groupNameOf(['y', 'z'], ['a'], assets, folders)).toBe('A')
    expect(groupNameOf(['y', 'z', 'x'], ['a'], assets, folders)).toBe('massets.groupName')
    expect(groupNameOf(['y', 'z', 'w'], ['a', 'c'], assets, folders)).toBe('massets.groupName')
    expect(groupNameOf(['y'], ['a'], assets, folders)).toBeUndefined()
    expect(groupNameOf(['x'], [], assets, folders)).toBeUndefined()
  })
})
