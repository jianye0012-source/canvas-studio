import { afterEach, describe, expect, it, vi } from 'vitest'

import { serveReel } from '../__tests__/reelApi'
import {
  addSubject, addVoice, backfillHistory, forRestore, loadSubjects, rateHistory, recordHistory, removeHistory, removeSubject, removeVoice, updateSubject,
  useHistory, useLibrary, useVoices, type Subject,
} from './library'

afterEach(() => vi.mocked(fetch).mockReset())

describe('loadSubjects', () => {
  it('keeps well-formed characters as saved', async () => {
    const saved = [{
      name: 'Mia',
      kind: 'character',
      description: 'red coat',
      image: '/a.png',
      id: 'c1',
      created: 1,
      voice: 'af_heart',
      states: [{ id: 'st', name: 'Rain', image: '/b.png', created: 2 }],
    }]
    serveReel({ items: { subjects: saved } })
    await loadSubjects()
    expect(useLibrary.getState().subjects).toEqual(saved)
  })

  it('fills missing fields and skips entries that are not objects', async () => {
    serveReel({ items: { subjects: [null, 'x', { name: 'Ghost', kind: 'monster', states: [{ name: 'Old' }, 3] }, { id: 'p1', states: 'bad' }] as never[] } })
    await loadSubjects()
    expect(useLibrary.getState().subjects).toEqual([
      { id: 's0', name: 'Ghost', kind: 'other', description: '', image: '', created: 0, states: [{ id: 's0', name: 'Old', image: '', created: 0 }] },
      { id: 'p1', name: '', kind: 'other', description: '', image: '', created: 0, states: [] },
    ])
  })

  it('saves only the subjects that changed', async () => {
    const reel = serveReel({ items: { subjects: [{ id: 'old', name: 'Old', kind: 'prop', description: '', image: '', created: 1 }] } })
    const id = await addSubject({ name: 'Mia', kind: 'character', description: '', image: '/a.png' })
    expect(useLibrary.getState().subjects.map((s) => s.id)).toEqual([id, 'old'])
    await updateSubject(id, (s) => ({ ...s, description: 'red coat' }))
    expect(reel.requests.filter((r) => r.method === 'POST').map((r) => r.body!.items.map((s: Subject) => s.id))).toEqual([[id], [id]])
    await removeSubject('old')
    expect(reel.requests.at(-1)).toMatchObject({ method: 'DELETE', path: '/api/comfyreel/subjects/old' })
    expect(reel.items.subjects.map((s) => [s.id, s.description])).toEqual([[id, 'red coat']])
  })
})

describe('voices', () => {
  it('saves through the voice routes and keeps the newest first', async () => {
    const reel = serveReel({ voices: [{ id: 'old', name: 'Old', audio: 'old.wav' }] })
    const id = await addVoice('Kid', 'kid.wav', { lang: 'zh', designed: true })
    expect(reel.requests.find((r) => r.method === 'POST')).toEqual({ method: 'POST', path: '/api/comfyreel/voices', body: { name: 'Kid', audio: 'kid.wav', lang: 'zh', designed: true } })
    expect(useVoices.getState().voices.map((v) => v.id)).toEqual([id, 'old'])
    await removeVoice('old')
    expect(reel.requests.at(-1)).toEqual({ method: 'DELETE', path: '/api/comfyreel/voices/old', body: undefined })
    expect(useVoices.getState().voices.map((v) => v.id)).toEqual([id])
  })
})

describe('history', () => {
  it('records, rates and removes through the history route', async () => {
    const sent: { method: string; body: unknown }[] = []
    vi.mocked(fetch).mockImplementation(async (_: string | URL | Request, init?: RequestInit) => {
      if (init?.method) sent.push({ method: init.method, body: JSON.parse(init.body as string) })
      return Response.json({ entries: [{ src: '/a.png', kind: 'image', name: '', prompt: '', project: 'p', node: 'n', created: 1 }] })
    })
    const entry = { src: '/a.png', kind: 'image' as const, name: '', prompt: '', project: 'p', node: 'n', created: 1 }
    recordHistory([entry])
    backfillHistory([entry])
    rateHistory(['/a.png'], 3)
    removeHistory(['/a.png'])
    await vi.waitFor(() => expect(sent).toHaveLength(4))
    expect(sent).toEqual([
      { method: 'POST', body: { items: [entry] } },
      { method: 'POST', body: { items: [entry], at: 'end' } },
      { method: 'PATCH', body: { srcs: ['/a.png'], rating: 3 } },
      { method: 'PATCH', body: { srcs: ['/a.png'], removed: true } },
    ])
    await vi.waitFor(() => expect(useHistory.getState().entries.map((e) => e.src)).toEqual(['/a.png']))
  })
})

describe('restoring a version', () => {
  it('clears the running job a snapshot may have caught, and keeps the rest', () => {
    const nodes = [
      { id: 'a', type: 'video', position: { x: 0, y: 0 }, selected: true, data: { name: 'A', prompt: 'p', job: { id: 'j', started: 1, result: '' }, failedJob: 'old', outputs: ['/x.png'] } },
    ] as never
    const [back] = forRestore(nodes)
    expect(back.selected).toBe(false)
    expect(back.data.job).toBeNull()
    expect(back.data.failedJob).toBeUndefined()
    expect(back.data.outputs).toEqual(['/x.png'])
    expect(back.data.prompt).toBe('p')
  })
})
