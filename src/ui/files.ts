import { uploadFile } from '../platform/gateway/api'
import { toastError } from './Toast'

export type MediaKind = 'image' | 'video' | 'audio'

export interface Picked { url: string; kind: MediaKind; name: string; size: number }

export function kindOfFile(type: string): MediaKind | null {
  if (type.startsWith('image/')) return 'image'
  if (type.startsWith('video/')) return 'video'
  if (type.startsWith('audio/')) return 'audio'
  return null
}

export async function uploadAll(files: File[]): Promise<Picked[]> {
  const media = files.filter((f) => kindOfFile(f.type))
  return Promise.all(media.map(async (f) => ({ url: await uploadFile(f, f.name), kind: kindOfFile(f.type)!, name: f.name.replace(/\.[^.]+$/, ''), size: f.size })))
}

export function pickFiles(accept: string, multiple: boolean): Promise<Picked[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    input.multiple = multiple
    input.onchange = () => uploadAll([...(input.files ?? [])]).then(resolve, (e: unknown) => {
      toastError(e)
      resolve([])
    })
    input.oncancel = () => resolve([])
    input.click()
  })
}
