import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { canvas, node } from '../__tests__/graph'
import { useReel } from '../canvas/store'
import { defaultSettings } from './settings'

const handlers = new Map<string, (data: unknown) => void>()
const finish = new Map<string, (files: string[]) => void>()
const fail = new Map<string, (e: Error) => void>()
let ids = 0

vi.mock('../platform/gateway/ws', () => ({
  PREVIEW: 'b_preview',
  CLIENT_ID: 'test',
  onComfyEvent: (type: string, h: (data: unknown) => void) => { handlers.set(type, h); return () => handlers.delete(type) },
}))
vi.mock('../platform/gateway/queue', () => ({
  queuePrompt: vi.fn<() => Promise<string>>(async () => `p${++ids}`),
  interrupt: vi.fn<() => Promise<void>>(async () => {}),
  waitForFiles: vi.fn<(id: string) => Promise<string[]>>((id) => new Promise((resolve, reject) => { finish.set(id, resolve); fail.set(id, reject) })),
  targetHosts: () => ['local'],
}))

const { startJobs, run } = await import('./jobs')
const { usePreview } = await import('./previews')

const settle = () => new Promise((r) => setTimeout(r, 0))
const emit = (type: string, data: unknown) => handlers.get(type)!(data)
const blob = () => new Blob([new Uint8Array([1])], { type: 'image/jpeg' })

let made = 0
const revoked: string[] = []
let stop = () => {}

beforeEach(() => {
  ids = 0
  made = 0
  revoked.length = 0
  finish.clear()
  fail.clear()
  useReel.setState({ nodes: [], edges: [] })
  usePreview.setState({}, true)
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:${++made}`)
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url) => void revoked.push(url))
  stop = startJobs([])
})

afterEach(() => {
  stop()
  vi.restoreAllMocks()
})

const image = () => canvas(node('image', { model: 'z-image-turbo', prompt: 'a lighthouse', settings: defaultSettings('image') }))

describe('latent previews', () => {
  it('go to the job named in the frame, replace the last one and clear with the result', async () => {
    const a = image()
    await run(a.id)
    await settle()
    emit('b_preview', { blob: blob(), promptId: 'p1' })
    emit('b_preview', { blob: blob(), promptId: 'other-tab' })
    expect(usePreview.getState()).toEqual({ p1: 'blob:1' })
    emit('b_preview', { blob: blob(), promptId: 'p1' })
    expect(usePreview.getState()).toEqual({ p1: 'blob:2' })
    expect(revoked).toEqual(['blob:1'])
    finish.get('p1')!(['/api/view?filename=a.png'])
    await settle()
    expect(usePreview.getState()).toEqual({})
    expect(revoked).toEqual(['blob:1', 'blob:2'])
  })

  it('without a prompt id belong to the prompt that is executing, and clear on failure', async () => {
    const a = image()
    await run(a.id)
    await settle()
    emit('b_preview', { blob: blob() })
    expect(usePreview.getState()).toEqual({})
    emit('executing', { prompt_id: 'p1', node: '3' })
    emit('b_preview', { blob: blob() })
    expect(usePreview.getState()).toEqual({ p1: 'blob:1' })
    emit('executing', { prompt_id: 'p1', node: null })
    emit('b_preview', { blob: blob() })
    expect(usePreview.getState()).toEqual({ p1: 'blob:1' })
    fail.get('p1')!(new Error('cancelled'))
    await settle()
    expect(usePreview.getState()).toEqual({})
    expect(revoked).toEqual(['blob:1'])
  })
})
