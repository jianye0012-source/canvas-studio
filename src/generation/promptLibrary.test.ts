import { beforeEach, describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => ({ file: [] as unknown }))
vi.mock('../platform/gateway/userStore', () => ({
  listItems: async () => store.file,
  syncItems: async (_: string, __: unknown, after: unknown) => { store.file = after },
}))

import { addOwn, builtIns, kindFor, loadOwn, markRecent, matching, recentIds, removeOwn, updateOwn, usePromptLibrary, withSeparator } from './promptLibrary'

beforeEach(() => { store.file = []; usePromptLibrary.setState({ own: [], loaded: false }); localStorage.clear() })

describe('prompt library', () => {
  it('offers built-in presets per node kind', () => {
    const all = builtIns()
    expect(all.length).toBeGreaterThan(10)
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length)
    for (const kind of ['image', 'video', 'audio', 'text'] as const) expect(matching(all, kind, '').length).toBeGreaterThanOrEqual(3)
    expect(kindFor('script')).toBe('text')
    expect(kindFor('video')).toBe('video')
  })

  it('keeps my presets in the database across projects', async () => {
    const id = await addOwn('Dusk', 'golden dusk light', ['image'])
    expect(store.file).toEqual([expect.objectContaining({ id, name: 'Dusk', text: 'golden dusk light', kinds: ['image'] })])
    expect((store.file as object[])[0]).not.toHaveProperty('own')
    usePromptLibrary.setState({ own: [] })
    await loadOwn()
    expect(usePromptLibrary.getState().own[0]).toMatchObject({ id, own: true })
    await updateOwn(id, { text: 'blue hour light' })
    expect(matching(usePromptLibrary.getState().own, 'image', 'blue')).toHaveLength(1)
    expect(matching(usePromptLibrary.getState().own, 'video', '')).toHaveLength(0)
    await removeOwn(id)
    expect(store.file).toEqual([])
  })

  it('names an unnamed preset after its text', async () => {
    await addOwn('  ', 'a very long prompt about a lighthouse keeper', ['text'])
    expect(usePromptLibrary.getState().own[0].name).toBe('a very long prompt about')
  })

  it('remembers recent picks, newest first', () => {
    markRecent('a'); markRecent('b'); markRecent('a')
    expect(recentIds()).toEqual(['a', 'b'])
  })

  it('separates an inserted preset from what is already typed', () => {
    expect(withSeparator('', 'x')).toBe('x')
    expect(withSeparator('a fox', 'x')).toBe(', x')
    expect(withSeparator('a fox, ', 'x')).toBe('x')
    expect(withSeparator('一只狐狸。', 'x')).toBe('x')
  })
})
