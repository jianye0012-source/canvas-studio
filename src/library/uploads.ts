import { create } from 'zustand'

import { useReel } from '../canvas/store'
import { call, send } from '../platform/gateway/api'
import type { MediaKind } from '../ui/files'

export interface UploadEntry { src: string; kind: MediaKind; name: string; project: string; created: number }

const UPLOADS = '/comfyreel/uploads'

export const useUploadList = create<{ entries: UploadEntry[] }>(() => ({ entries: [] }))

const show = (res: { entries: UploadEntry[] } | null) => useUploadList.setState({ entries: res?.entries ?? [] })

let writes = Promise.resolve()

const edit = (init: RequestInit) => {
  writes = writes.then(async () => show(await call<{ entries: UploadEntry[] }>(UPLOADS, init))).catch(() => { })
  return writes
}

export const loadUploads = async () => show(await call<{ entries: UploadEntry[] }>(UPLOADS))

export function recordUploads<T extends { url: string; kind: MediaKind; name: string }>(picked: T[]): T[] {
  const project = useReel.getState().id
  if (picked.length) void edit(send('POST', { items: picked.map((p) => ({ src: p.url, kind: p.kind, name: p.name, project, created: Date.now() })) }))
  return picked
}

export const removeUploads = (list: UploadEntry[]) => edit(send('DELETE', { items: list.map(({ src, project }) => ({ src, project })) }))
