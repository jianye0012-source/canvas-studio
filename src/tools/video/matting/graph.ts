import { mediaInfo } from '../../../platform/mediaInfo'
import { loadImage } from '../../../platform/media'
import { mediaTask, type Built } from '../../../generation/ops'
import type { Op } from '../../ops'
import { frameAt } from '../apiVideo'

export const GREEN = '#00b140'

export async function hasAudio(src: string): Promise<boolean> {
  return (await mediaInfo(src)).audio
}

/** The backdrop colour: the most common colour along the frame's border. */
async function backdropOf(video: string): Promise<string> {
  const img = await loadImage(await frameAt(video, 'first'))
  const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 })
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(img, 0, 0, 64, 64)
  const { data } = g.getImageData(0, 0, 64, 64)
  const counts = new Map<string, number>()
  for (let i = 0; i < 64; i++) for (const [x, y] of [[i, 0], [i, 63], [0, i], [63, i]]) {
    const k = (y * 64 + x) * 4
    const key = [data[k], data[k + 1], data[k + 2]].map((v) => (v >> 4) << 4).join(',')
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const rgb = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number)
  return `0x${rgb.map((v) => Math.min(255, v + 8).toString(16).padStart(2, '0')).join('')}`
}

/**
 * Matting without a segmentation model: the backdrop colour (picked, or read off the frame border) is keyed out into a video with
 * alpha. Works for footage on a plain backdrop, such as a green screen.
 */
export async function mattingGraph(video: string, op: Extract<Op, { type: 'matting' }>): Promise<Built> {
  const color = op.color ? op.color.replace('#', '0x') : await backdropOf(video)
  return mediaTask('video.chromakey', { src: video, color, similarity: 0.28, blend: 0.1 })
}
