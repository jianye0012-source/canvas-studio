import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useReel } from '../canvas/store'
import { recordUploads, removeUploads, useUploadList, type UploadEntry } from './uploads'

let sent: { method: string; body: unknown }[] = []
const fox: UploadEntry = { src: '/fox.png', kind: 'image', name: 'fox', project: 'p1', created: 5 }

beforeEach(() => {
  sent = []
  useReel.setState({ id: 'p1' })
  useUploadList.setState({ entries: [] })
  vi.mocked(fetch).mockImplementation(async (_input, init) => {
    sent.push({ method: init?.method ?? 'GET', body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined })
    return Response.json({ entries: [fox] })
  })
})

describe('files the user uploads through ComfyReel', () => {
  it('are recorded under the open project and handed on unchanged', async () => {
    const picked = [{ url: '/fox.png', kind: 'image' as const, name: 'fox', size: 3 }]
    expect(recordUploads(picked)).toBe(picked)
    await vi.waitFor(() => expect(useUploadList.getState().entries).toEqual([fox]))
    expect(sent).toEqual([{ method: 'POST', body: { items: [{ src: '/fox.png', kind: 'image', name: 'fox', project: 'p1', created: expect.any(Number) }] } }])
  })

  it('send nothing when no file came through', () => {
    expect(recordUploads([])).toEqual([])
    expect(sent).toEqual([])
  })

  it('lose only their record when deleted', async () => {
    await removeUploads([fox])
    expect(sent).toEqual([{ method: 'DELETE', body: { items: [{ src: '/fox.png', project: 'p1' }] } }])
  })
})
