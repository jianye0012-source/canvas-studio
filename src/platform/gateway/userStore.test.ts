import { afterEach, describe, expect, it, vi } from 'vitest'

import { readPref, writePref } from './userStore'

afterEach(() => vi.mocked(fetch).mockReset())

describe('preferences', () => {
  it('reads a saved value or falls back, and writes in order', async () => {
    const saved: Record<string, unknown> = { 'voice-favs': ['af_heart'] }
    const sent: unknown[] = []
    vi.mocked(fetch).mockImplementation(async (input: string | URL | Request, init?: RequestInit) => {
      const key = decodeURIComponent((input as string).split('/').pop()!)
      if (init?.method === 'PUT') {
        await new Promise((r) => setTimeout(r, sent.length ? 0 : 5))
        sent.push(JSON.parse(init.body as string).value)
        return Response.json({ ok: true })
      }
      return Response.json({ value: saved[key] ?? null })
    })
    expect(await readPref('voice-favs', [])).toEqual(['af_heart'])
    expect(await readPref('fonts', { pinned: [] })).toEqual({ pinned: [] })
    void writePref('toolbar', { a: 1 })
    await writePref('toolbar', { a: 2 })
    expect(sent).toEqual([{ a: 1 }, { a: 2 }])
  })
})
