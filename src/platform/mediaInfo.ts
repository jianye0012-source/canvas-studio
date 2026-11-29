import { api } from './gateway/api'

export interface MediaInfo { width: number; height: number; fps: number; frames: number; duration: number; audio: boolean }

const infos = new Map<string, Promise<MediaInfo>>()

export function mediaInfo(url: string): Promise<MediaInfo> {
  if (!infos.has(url)) {
    infos.set(url, api(`/comfyreel/media-info?${new URLSearchParams({ url })}`).then(async (res) => {
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error ?? `could not read ${url}`)
      const [num, den] = body.fps as [number, number]
      return { ...body, fps: num / (den || 1) } as MediaInfo
    }).catch((e) => {
      infos.delete(url)
      throw e
    }))
  }
  return infos.get(url)!
}
