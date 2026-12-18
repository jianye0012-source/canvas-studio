import { t } from '../platform/i18n'
import { KEYFRAMES_MAX, KEYFRAMES_MIN } from './keyframes'
import type { VideoMode } from './models'
export interface MediaCounts { images: number; videos: number; audios: number }

type Media = keyof MediaCounts

const IMAGE_MAX = 9
const REFERENCE_IMAGE_MAX = 17
const CLIP_MAX = 3

const LABEL: Record<Media, string> = { images: 'image', videos: 'video', audios: 'audio' }

const RANGES: Partial<Record<VideoMode, [Media, number, number]>> = {
  image: ['images', 1, 1],
  frames: ['images', 1, 2],
  keyframes: ['images', KEYFRAMES_MIN, KEYFRAMES_MAX],
  imageRef: ['images', 1, REFERENCE_IMAGE_MAX],
  videoRef: ['videos', 1, CLIP_MAX],
  audioRef: ['audios', 1, CLIP_MAX],
}

/** What a final cut is told about its draft, written after the draft's @ mention. */
export const FINAL_NOTE = 'is the approved rough cut of this very shot: keep its staging, action, camera path, cuts and timing, '
  + 'and render it in full quality with the detail of the references.'

function need(label: string, range: string, count: number): string {
  return count ? t('gen.modeMismatch', t(`gen.media.${label}`), count, range) : t('gen.modeNeed', t(`gen.media.${label}`), range)
}

export function modeBlocked(mode: VideoMode, counts: MediaCounts): string | null {
  const { images, videos, audios } = counts
  const media = images + videos + audios
  if (mode === 'text') return media ? t('gen.modeHasMedia') : null
  if (mode === 'reference') {
    if (!images && !videos) return need('any', `1~${IMAGE_MAX}`, 0)
    if (images > REFERENCE_IMAGE_MAX) return need('image', `0~${REFERENCE_IMAGE_MAX}`, images)
    if (videos > CLIP_MAX) return need('video', `0~${CLIP_MAX}`, videos)
    return audios > CLIP_MAX ? need('audio', `0~${CLIP_MAX}`, audios) : null
  }
  if (mode === 'long') return null
  if (mode === 'talking') return images === 1 && audios === 1 ? null : t('vm.talkingNeed')
  const [list, min, max] = RANGES[mode]!
  const count = counts[list]
  if (count < min || count > max) return need(LABEL[list], min === max ? `${max}` : `${min}~${max}`, count)
  return null
}

export function ignoredMedia(mode: VideoMode, counts: MediaCounts): ('images' | 'videos')[] {
  const own = mode === 'talking' ? 'images' : RANGES[mode]?.[0]
  return own ? (['images', 'videos'] as const).filter((m) => counts[m] && m !== own) : []
}

export function modeIgnored(mode: VideoMode, counts: MediaCounts): string | null {
  const ignored = ignoredMedia(mode, counts)
  return ignored.length ? t('vm.ignored', ignored.map((m) => t(`gen.media.${LABEL[m]}`)).join(t('vm.and'))) : null
}

const FALLBACK: VideoMode[] = ['image', 'frames', 'imageRef', 'videoRef', 'audioRef', 'talking']

export function bestMode(counts: MediaCounts, modes?: VideoMode[]): VideoMode {
  const { images, videos, audios } = counts
  if (!images && !videos && !audios) return 'text'
  const open = (mode: VideoMode) => (!modes || modes.includes(mode)) && !modeBlocked(mode, counts)
  if (videos && open(images ? 'reference' : 'videoRef')) return images ? 'reference' : 'videoRef'
  if (open('reference')) return 'reference'
  return FALLBACK.find(open) ?? 'text'
}

export function effectiveMode(mode: VideoMode | undefined, counts: MediaCounts, modes?: VideoMode[]): VideoMode {
  return mode && (!modes || modes.includes(mode)) && !modeBlocked(mode, counts) ? mode : bestMode(counts, modes)
}
