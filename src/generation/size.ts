import { ratioOf } from './models'
import type { ImageSettings } from './settings'
import { defaultVideoResolution } from './defaults'
import { fitArea } from '../platform/snap'

const AREA: Record<string, number> = { '1K': 1024 * 1024, '2K': 2048 * 2048, '4K': 2048 * 2048 }

export function imageSize({ ratio, resolution, size }: Pick<ImageSettings, 'ratio' | 'resolution' | 'size'>): [number, number] {
  if (size) return size
  return fitArea(ratioOf(ratio), AREA[resolution] ?? AREA['1K'], 16)
}

export const VIDEO_AREAS: Record<string, number> = { '480p': 854 * 480, '720p': 1280 * 720, '1080p': 1920 * 1080 }

/** The video resolution a setting names; a setting that names none of them is the default video resolution. */
export const videoResolution = (resolution?: string) => (resolution && resolution in VIDEO_AREAS ? resolution : defaultVideoResolution())

export function videoSize(r: number, resolution?: string): [number, number] {
  return fitArea(r, VIDEO_AREAS[videoResolution(resolution)], 32)
}
