import { afterEach, describe, expect, it, vi } from 'vitest'

import { project, serveReel } from '../__tests__/reelApi'
import { loadProject } from './projects'
import { useReel, type Project, type ReelNode } from './store'
import { setProgress } from '../generation/progress'
import { flush, startSync, useUnsaved } from './sync'

const memo = (id: string, text: string) => ({
  id,
  type: 'memo',
  position: { x: 0, y: 0 },
  data: { name: id, prompt: '', model: '', settings: {}, outputs: [], current: 0, text, job: null, error: '' },
}) as ReelNode

const canvas = (a: string, b: string): Project => ({ name: 'Canvas', nodes: [memo('n-a', a), memo('n-b', b)], edges: [], viewport: { x: 0, y: 0, zoom: 1 } })

const texts = (p: { nodes: { id: string; data: { text?: string } }[] }) => Object.fromEntries(p.nodes.map((n) => [n.id, n.data.text]))

/** Both ways a save reaches the server: the whole canvas (PUT) and the changes only (POST …/changes). */
const saves = (reel: { requests: { method: string; path: string; body?: any }[] }) =>
  reel.requests.filter((r) => r.method === 'PUT' || (r.method === 'POST' && r.path.endsWith('/changes')))

let stop = () => {}

afterEach(() => {
  stop()
  vi.mocked(fetch).mockReset()
})

async function open() {
  const loaded = (await loadProject('p'))!
  useReel.getState().load('p', loaded)
  const report = vi.fn<(saved: boolean) => void>()
  stop = startSync('p', loaded, report)
  return report
}

describe('sync', () => {
  it('merges a save that lost the race to another tab instead of overwriting it', async () => {
    const reel = serveReel({ projects: { p: project(canvas('a', 'b'), 1) } })
    const report = await open()
    const serve = vi.mocked(fetch).getMockImplementation()!
    let raced = false
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      const saving = init?.method === 'PUT' || (init?.method === 'POST' && String(input).includes('/changes'))
      if (saving && !raced) {
        raced = true
        reel.projects.p = project(canvas('a', 'b from tab 2'), 2)
      }
      return serve(input, init)
    })
    useReel.getState().patch('n-a', { text: 'a from tab 1' })
    await flush()
    expect(saves(reel).map((r) => r.body!.base)).toEqual([1, 2])
    expect(reel.projects.p.rev).toBe(3)
    expect(texts(reel.projects.p.data as Project)).toEqual({ 'n-a': 'a from tab 1', 'n-b': 'b from tab 2' })
    expect(texts(useReel.getState())).toEqual({ 'n-a': 'a from tab 1', 'n-b': 'b from tab 2' })
    expect(report).not.toHaveBeenCalled()
  })

  it('creates a project that does not exist yet from revision 0', async () => {
    const reel = serveReel()
    useReel.getState().load('p', canvas('a', 'b'))
    stop = startSync('p', null, vi.fn<(saved: boolean) => void>())
    await vi.waitFor(() => expect(reel.projects.p?.rev).toBe(1))
    expect(reel.requests.find((r) => r.method === 'PUT')?.body?.base).toBe(0)
  })

  it('sends the unsaved edit at once when the page unloads, kept alive and based on the loaded revision', async () => {
    const reel = serveReel({ projects: { p: project(canvas('a', 'b'), 1) } })
    await open()
    reel.requests.length = 0
    useReel.getState().patch('n-a', { text: 'last edit' })
    dispatchEvent(new Event('beforeunload'))
    expect(reel.requests.map((r) => [r.method, r.body?.base])).toEqual([['PUT', 1]])
    expect(vi.mocked(fetch).mock.lastCall?.[1]?.keepalive).toBe(true)
    await vi.waitFor(() => expect(reel.projects.p.rev).toBe(2))
    expect(texts(reel.projects.p.data as Project)['n-a']).toBe('last edit')
  })

  it('sends a body over 64 KiB at unload without keepalive', async () => {
    const reel = serveReel({ projects: { p: project(canvas('a', 'b'), 1) } })
    await open()
    reel.requests.length = 0
    useReel.getState().patch('n-a', { text: 'x'.repeat(70000) })
    dispatchEvent(new Event('beforeunload'))
    expect(reel.requests.map((r) => r.method)).toEqual(['PUT'])
    expect(vi.mocked(fetch).mock.lastCall?.[1]?.keepalive).toBe(false)
  })

  it('sends nothing at unload when everything is saved', async () => {
    const reel = serveReel({ projects: { p: project(canvas('a', 'b'), 1) } })
    await open()
    reel.requests.length = 0
    dispatchEvent(new Event('beforeunload'))
    expect(reel.requests).toEqual([])
  })

  it('merges with the unload save when the page stays after all', async () => {
    const reel = serveReel({ projects: { p: project(canvas('a', 'b'), 1) } })
    await open()
    useReel.getState().patch('n-a', { text: 'sent at unload' })
    dispatchEvent(new Event('beforeunload'))
    await vi.waitFor(() => expect(reel.projects.p.rev).toBe(2))
    useReel.getState().patch('n-b', { text: 'after staying' })
    await flush()
    expect(reel.projects.p.rev).toBe(3)
    expect(saves(reel).map((r) => r.body!.base)).toEqual([1, 2])
    expect(texts(reel.projects.p.data as Project)).toEqual({ 'n-a': 'sent at unload', 'n-b': 'after staying' })
  })

  it('reports a failing save once and keeps the edit for the retry', async () => {
    const reel = serveReel({ projects: { p: project(canvas('a', 'b'), 1) } })
    const report = await open()
    const serve = vi.mocked(fetch).getMockImplementation()!
    vi.mocked(fetch).mockImplementation(async (input, init) => ((init?.method === 'PUT' || (init?.method === 'POST' && String(input).includes('/changes'))) ? new Response('', { status: 500 }) : serve(input, init)))
    useReel.getState().patch('n-a', { text: 'edited' })
    await flush()
    await flush()
    expect(report.mock.calls).toEqual([[false]])
    expect(useUnsaved.getState()).toBe(true)
    vi.mocked(fetch).mockImplementation(serve)
    await flush()
    expect(report.mock.calls).toEqual([[false], [true]])
    expect(useUnsaved.getState()).toBe(false)
    expect(texts(reel.projects.p.data as Project)['n-a']).toBe('edited')
  })

  it('does not save when only generation progress changes', async () => {
    const reel = serveReel({ projects: { p: project(canvas('a', 'b'), 1) } })
    await open()
    reel.requests.length = 0
    vi.useFakeTimers()
    try {
      for (const value of [0.1, 0.2, 0.3, 0.4]) setProgress('job-1', value)
      await vi.advanceTimersByTimeAsync(2000)
    } finally {
      vi.useRealTimers()
    }
    expect(reel.requests).toEqual([])
  })

  it('saves once for a burst of edits, not once per keystroke', async () => {
    const reel = serveReel({ projects: { p: project(canvas('a', 'b'), 1) } })
    await open()
    reel.requests.length = 0
    vi.useFakeTimers()
    try {
      for (const text of ['h', 'he', 'hel', 'hell', 'hello']) {
        useReel.getState().patch('n-a', { text })
        await vi.advanceTimersByTimeAsync(100)
      }
      await vi.advanceTimersByTimeAsync(700)
    } finally {
      vi.useRealTimers()
    }
    const sent = saves(reel)
    expect(sent).toHaveLength(1)
    expect(sent[0].path.endsWith('/changes')).toBe(true)
    expect(texts(reel.projects.p.data as Project)['n-a']).toBe('hello')
  })

  it('does nothing when no canvas is open', async () => {
    const reel = serveReel()
    useReel.setState({ id: '' })
    await flush()
    expect(reel.requests).toEqual([])
  })

  it('saves only what changed, not the whole canvas', async () => {
    const reel = serveReel({ projects: { p: project(canvas('a', 'b'), 1) } })
    await open()
    useReel.getState().patch('n-b', { text: 'only b' })
    await flush()
    const [sent] = saves(reel)
    expect(sent.path.endsWith('/changes')).toBe(true)
    expect(sent.body!.nodes.map((n: { id: string }) => n.id)).toEqual(['n-b'])
    expect(sent.body!.project).toBeUndefined()
    expect(sent.body!.order).toBeUndefined()
    expect(sent.body!.base).toBe(1)
    expect(texts(reel.projects.p.data as Project)).toEqual({ 'n-a': 'a', 'n-b': 'only b' })
  })

  it('does not write again when nothing changed since the last save', async () => {
    const reel = serveReel({ projects: { p: project(canvas('a', 'b'), 1) } })
    await open()
    useReel.getState().patch('n-a', { text: 'once' })
    await flush()
    reel.requests.length = 0
    await flush()
    expect(saves(reel)).toEqual([])
    expect(reel.projects.p.rev).toBe(2)
  })
})
