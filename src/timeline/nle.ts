import { t } from '../platform/i18n'
import type { NodeOf } from '../canvas/store'
import { exportHeight, FPS, outputSize } from './export'
import { endOf, fadesOf, mainTrack, speedOf, videoEnd, type Matrix, type TextItem, type Timeline } from './model'
import { sourceUrl } from './sources'
import { shownTexts } from './text'
import { zip, type ZipEntry } from './zip'

export interface Item {
  clipId: string
  type: 'video' | 'audio'
  name: string
  src: string
  track: number
  trackHidden: boolean
  startTime: number
  endTime: number
  startPosition: number
  endPosition: number
  sourceDuration: number
  speed: number
  decibel: number
  fadeIn: number
  fadeOut: number
  /** the sound of a video clip, placed on an audio track of the project */
  embedded?: boolean
  width: number
  height: number
  transform?: Matrix
}

export interface Project {
  name: string
  fps: number
  width: number
  height: number
  duration: number
  videoVolume: number
  audioVolume: number
  videoItems: Item[]
  audioItems: Item[]
  texts: TextItem[]
}

export const RESOURCES = 'Resources'
const EXT: Record<string, string> = {
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav',
  'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/ogg': 'ogg', 'audio/flac': 'flac',
}

export const safeName = (s: string) => s.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim() || 'timeline'
export const secToFrames = (sec: number, fps: number) => Math.max(0, Math.round(sec * fps))

export function hash(s: string) {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(36)
}

const extOf = (s: string) => /\.([a-z0-9]{1,8})$/i.exec(s)?.[1].toLowerCase()

export function projectOf(tl: Timeline, node: NodeOf<'video'>): Project {
  if (!tl.clips.length) throw new Error(t('nle.blockEmpty'))
  const main = mainTrack(tl)
  const [width, height] = outputSize(tl, exportHeight(node))
  const k = width / outputSize(tl, 1080)[0]
  // the project ends where the cut's picture ends, as the MP4 does: longer audio (a whole music track) is trimmed to it
  const end = videoEnd(tl)
  const items = tl.clips.flatMap((c): Item[] => {
    const audioTrack = c.zIndex - tl.videoTrackCount
    if (c.type === 'audio' && (tl.audioTrackMutedPerTrack[audioTrack] || tl.audioTrackHiddenPerTrack[audioTrack] || c.startTime >= end)) return []
    const url = sourceUrl(c.sourceNodeId)
    if (!url) return []
    const src = new URL(url, location.origin)
    const muted = c.type === 'video' && (c.embedAudioMuted || tl.videoAudioMutedPerTrack[c.zIndex])
    const until = c.type === 'audio' ? Math.min(endOf(c), end) : endOf(c)
    const [fadeIn, fadeOut] = c.type === 'audio' ? fadesOf(tl, c) : [0, 0]
    const item: Item = {
      clipId: c.id, type: c.type, name: src.searchParams.get('filename') ?? c.type, src: src.href,
      track: c.type === 'video' ? main - c.zIndex : audioTrack, trackHidden: c.type === 'video' && !!tl.videoTrackHiddenPerTrack[c.zIndex],
      startTime: c.startTime, endTime: until, startPosition: c.sourceOffset, endPosition: c.sourceOffset + (until - c.startTime) * speedOf(c), sourceDuration: c.sourceDuration,
      speed: speedOf(c), decibel: muted ? -60 : c.decibel ?? 0, fadeIn, fadeOut, width: c.width, height: c.height,
      ...(c.type === 'video' && c.transform ? { transform: [[c.transform[0][0], 0, c.transform[0][2] * k], [0, c.transform[1][1], c.transform[1][2] * k]] as Matrix } : {}),
    }
    // a video clip's own sound goes on an audio track below the added audio, as the MP4 mixes it in
    const sound = c.type === 'video' && !muted && !tl.videoTrackHiddenPerTrack[c.zIndex]
      ? [{ ...item, type: 'audio' as const, embedded: true, track: tl.clips.length + (main - c.zIndex), trackHidden: false, transform: undefined }]
      : []
    return [item, ...sound]
  })
  if (!items.length) throw new Error(t('nle.blockNoUrl'))
  if (tl.clips.some((c) => !sourceUrl(c.sourceNodeId))) throw new Error(t('nle.blockPartialUrl'))
  const texts = shownTexts(tl).filter((x) => x.text.trim() && x.endTime > x.startTime && x.startTime < end).map((x) => ({ ...x, endTime: Math.min(x.endTime, end) }))
  return {
    name: node.data.name || t('nle.defaultSequence'), fps: FPS, width, height,
    duration: end,
    videoVolume: tl.videoAudioVolume, audioVolume: tl.audioTrackVolume,
    videoItems: items.filter((x) => x.type === 'video'), audioItems: items.filter((x) => x.type === 'audio'), texts,
  }
}

export const tracksOf = (items: Item[]) => [...new Set(items.map((x) => x.track))].sort((a, b) => a - b)
  .map((track) => items.filter((x) => x.track === track).sort((a, b) => a.startTime - b.startTime || a.clipId.localeCompare(b.clipId)))

export const uniqueSources = (p: Project) => [...new Map([...p.videoItems, ...p.audioItems].map((x) => [x.src, x])).values()]

async function download(item: Item, index: number): Promise<ZipEntry> {
  const res = await fetch(item.src).catch(() => null)
  if (!res) throw new Error(t('nle.downloadFailed', item.name))
  if (!res.ok) throw new Error(t('nle.downloadFailedStatus', item.name, res.status))
  const data = new Uint8Array(await res.arrayBuffer())
  if (!data.length) throw new Error(t('nle.assetEmpty', item.name))
  const ext = extOf(item.name) ?? EXT[res.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ?? ''] ?? (item.type === 'audio' ? 'mp3' : 'mp4')
  return { path: `${RESOURCES}/${String(index + 1).padStart(2, '0')}-${safeName(item.name.replace(/\.[a-z0-9]{1,8}$/i, ''))}-${hash(item.src)}.${ext}`, data }
}

export async function pack(p: Project, build: (paths: Map<string, string>) => ZipEntry[]): Promise<Blob> {
  const sources = uniqueSources(p)
  const media = await Promise.all(sources.map(download))
  return zip([...build(new Map(sources.map((s, i) => [s.src, media[i].path]))), ...media])
}
