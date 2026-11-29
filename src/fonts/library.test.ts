import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const row = (family: string) => ({ family, file: `${family}.ttf`, license: 'OFL-1.1' })
const lib = (ready: string[], more: { downloading?: boolean; error?: string | null } = {}) => ({ fonts: ready.map(row), ready: ready.length, total: 3, downloading: false, error: null, ...more })

let replies: object[]
let posts: number

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers()
  posts = 0
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    if (input === '/comfyreel/font-library/download' && init?.method === 'POST') posts++
    else if (input !== '/comfyreel/font-library' || init?.method) return new Response('', { status: 404 })
    return Response.json(replies.length > 1 ? replies.shift() : replies[0])
  }))
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const families = (fonts: { family: string; source: string }[]) => fonts.filter((f) => f.source === 'bundled').map((f) => f.family)

describe('bundled font library', () => {
  it('shows the ready fonts and picks up new ones while the rest download', async () => {
    replies = [lib(['A'], { downloading: true }), lib(['A', 'B'], { downloading: true }), lib(['A', 'B', 'C'])]
    const { loadCatalog, useFonts } = await import('./library')
    await loadCatalog()
    expect(families(useFonts.getState().fonts)).toEqual(['A'])
    expect(useFonts.getState().download).toEqual({ ready: 1, total: 3, downloading: true, error: null })
    await vi.advanceTimersByTimeAsync(2000)
    expect(families(useFonts.getState().fonts)).toEqual(['A', 'B'])
    await vi.advanceTimersByTimeAsync(2000)
    expect(families(useFonts.getState().fonts)).toEqual(['A', 'B', 'C'])
    expect(useFonts.getState().download.downloading).toBe(false)
    const calls = vi.mocked(fetch).mock.calls.length
    await vi.advanceTimersByTimeAsync(10_000)
    expect(vi.mocked(fetch).mock.calls.length).toBe(calls)
  })

  it('keeps uploaded fonts first when bundled ones arrive', async () => {
    replies = [lib([], { downloading: true }), lib(['A'])]
    const { loadCatalog, useFonts } = await import('./library')
    await loadCatalog()
    useFonts.setState((s) => ({ fonts: [{ family: 'Mine', source: 'uploaded', url: '/x' }, ...s.fonts] }))
    await vi.advanceTimersByTimeAsync(2000)
    expect(useFonts.getState().fonts.map((f) => f.family)).toEqual(['Mine', 'A'])
  })

  it('reports a failed download and starts again on retry', async () => {
    replies = [lib(['A'], { error: 'B: network down' })]
    const { loadCatalog, retryDownload, useFonts } = await import('./library')
    await loadCatalog()
    expect(useFonts.getState().download).toEqual({ ready: 1, total: 3, downloading: false, error: 'B: network down' })
    replies = [lib(['A'], { downloading: true }), lib(['A', 'B', 'C'])]
    await retryDownload()
    expect(posts).toBe(1)
    expect(useFonts.getState().download).toMatchObject({ downloading: true, error: null })
    await vi.advanceTimersByTimeAsync(2000)
    expect(useFonts.getState().download).toEqual({ ready: 3, total: 3, downloading: false, error: null })
    expect(families(useFonts.getState().fonts)).toEqual(['A', 'B', 'C'])
  })

  it('keeps the list when the retry request fails', async () => {
    replies = [lib(['A'], { error: 'B: network down' })]
    const { loadCatalog, retryDownload, useFonts } = await import('./library')
    await loadCatalog()
    vi.mocked(fetch).mockResolvedValueOnce(new Response('', { status: 500 }))
    await expect(retryDownload()).rejects.toThrow('500')
    expect(families(useFonts.getState().fonts)).toEqual(['A'])
    expect(useFonts.getState().download.error).toBe('B: network down')
  })

  it('keeps checking when one poll fails', async () => {
    replies = [lib([], { downloading: true })]
    const { loadCatalog, useFonts } = await import('./library')
    await loadCatalog()
    vi.mocked(fetch).mockRejectedValueOnce(new Error('offline'))
    await vi.advanceTimersByTimeAsync(2000)
    replies = [lib(['A', 'B', 'C'])]
    await vi.advanceTimersByTimeAsync(2000)
    expect(useFonts.getState().download.ready).toBe(3)
  })
})
