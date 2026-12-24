import { call, send } from './api'

const queues = new Map<string, Promise<unknown>>()

function queued<T>(lane: string, job: () => Promise<T>): Promise<T> {
  const next = (queues.get(lane) ?? Promise.resolve()).catch(() => { }).then(job)
  queues.set(lane, next)
  return next
}

const prefUrl = (key: string) => `/comfyreel/prefs/${encodeURIComponent(key)}`

export async function readPref<T>(key: string, fallback: T): Promise<T> {
  return (await call<{ value: T | null }>(prefUrl(key)))?.value ?? fallback
}

export const writePref = (key: string, value: unknown) => queued(`pref:${key}`, () => call(prefUrl(key), send('PUT', { value })))

export type Collection = 'subjects' | 'asset-folders' | 'palettes' | 'camera-moves' | 'materials' | 'prompt-presets' | 'opening-presets' | 'templates' | 'media-assets'

export async function listItems<T>(kind: Collection): Promise<T[]> {
  return (await call<{ items: T[] }>(`/comfyreel/${kind}`))?.items ?? []
}

export function syncItems<T extends { id: string }>(kind: Collection, before: T[], after: T[]): Promise<void> {
  const old = new Map(before.map((x) => [x.id, JSON.stringify(x)]))
  const changed = after.filter((x) => old.get(x.id) !== JSON.stringify(x))
  const gone = before.filter((x) => !after.some((y) => y.id === x.id)).map((x) => x.id)
  return queued(`items:${kind}`, async () => {
    if (changed.length) await call(`/comfyreel/${kind}`, send('POST', { items: changed }))
    for (const id of gone) await call(`/comfyreel/${kind}/${encodeURIComponent(id)}`, { method: 'DELETE' })
  })
}
