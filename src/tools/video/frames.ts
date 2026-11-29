import { sizeFor } from '../../canvas/layout'
import { rightOf } from '../../canvas/placement'
import { useReel, type ReelNode } from '../../canvas/store'
import { t } from '../../platform/i18n'
import { openVideo, seek } from '../../platform/media'
import { cropToUrl } from '../image/transform'

export type FrameAt = 'first' | 'current' | 'last'

export const liveTime = (id: string) => document.querySelector<HTMLVideoElement>(`.react-flow__node[data-id="${id}"] video`)?.currentTime ?? 0

export async function grabFrame(src: string, at: FrameAt, current: number): Promise<{ url: string; aspect: number }> {
  const video = await openVideo(src)
  await seek(video, at === 'first' ? 0 : at === 'last' ? video.duration : current)
  const url = await cropToUrl(video, 0, 0, video.videoWidth, video.videoHeight, `frame-${at}.png`)
  return { url, aspect: video.videoWidth / video.videoHeight }
}

function frameStamp(seconds: number): string {
  const ms = Math.round(Math.max(0, seconds) * 1000)
  const pad = (v: number, n = 2) => String(v).padStart(n, '0')
  const [h, m, s] = [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60]
  return `${h ? `${pad(h)}:` : ''}${pad(m)}:${pad(s)}.${pad(ms % 1000, 3)}`
}

export async function captureFrame(source: ReelNode, src: string, at: FrameAt, current: number): Promise<string> {
  const { url, aspect } = await grabFrame(src, at, current)
  const { addNode, link } = useReel.getState()
  const name = at === 'current' ? t('pav.frameShot', frameStamp(current)) : t(`tools.frame.${at}`)
  link(source.id, addNode('image', rightOf(source, ...sizeFor(aspect)), { outputs: [url], aspect, name }))
  return name
}
