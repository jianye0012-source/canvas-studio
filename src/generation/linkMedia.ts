import { ask } from '../platform/llm'
import { openVideo, seek, uploadCanvas } from '../platform/media'
import { fill } from '../platform/prompt'
import score from './prompts/score.md?raw'

export const SCORED = ['music', 'sfx']

const SHEET_FRAMES = 4
const SHEET_COLS = 2
const FRAME_W = 512

const SCORE_SYSTEM = fill(score)

export const sheetTimes = (duration: number, count = SHEET_FRAMES) => Array.from({ length: count }, (_, i) => (duration * (i + 0.5)) / count)

async function videoSheet(src: string): Promise<string> {
  const video = await openVideo(src, 'data')
  const h = Math.round((FRAME_W * video.videoHeight) / Math.max(1, video.videoWidth))
  const c = document.createElement('canvas')
  c.width = FRAME_W * SHEET_COLS
  c.height = h * Math.ceil(SHEET_FRAMES / SHEET_COLS)
  const g = c.getContext('2d')!
  for (const [i, t] of sheetTimes(video.duration).entries()) {
    await seek(video, t)
    g.drawImage(video, (i % SHEET_COLS) * FRAME_W, Math.floor(i / SHEET_COLS) * h, FRAME_W, h)
  }
  return uploadCanvas(c, 'video-frames.png')
}

export const sheetNote = (index: number) => `Image ${index} shows ${SHEET_FRAMES} frames of the connected video in time order (left to right, top to bottom).`

export async function withVideoFrames(prompt: string, images: string[], videos: string[]): Promise<[string, string[]]> {
  if (!videos.length) return [prompt, images]
  const sheet = await videoSheet(videos[0])
  return [`${prompt}\n\n${sheetNote(images.length + 1)}`, [...images, sheet]]
}

export async function withPictureMood(prompt: string, images: string[]): Promise<string> {
  if (!images.length) return prompt
  const mood = await ask(prompt || 'Describe the sound for this picture.', SCORE_SYSTEM, images.slice(0, 1))
  return [prompt, mood].filter((s) => s.trim()).join(', ')
}
