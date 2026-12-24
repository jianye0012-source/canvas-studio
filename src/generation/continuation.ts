import { mediaOp } from '../platform/gateway/tasks'
import { mediaInfo } from '../platform/mediaInfo'
import { realModel } from './modelRef'
import { mediaTask, type Built } from './ops'

export const FPS = 24
export const OVERLAP = 1

export const alignFrames = (frames: number) => Math.max(1, Math.round(frames))

const CONTINUE = 'The video opens on this frame, the last moment of the previous take, and carries on from there in one continuous shot: '
  + 'the same people, look, place, light and camera; the motion keeps going without a cut or a jump.'

export interface Continue {
  prompt: string
  width: number
  height: number
  frames: number
  turbo: boolean
  first?: string
  last?: string
  refs?: string[]
  prefix?: string
  /** carry on from this video: its frame at `from` (in frames at FPS) opens the next take */
  tail?: { video: string; from: number; sound: boolean }
  audio?: { src: string; start: number }
  model?: string
}

/** The still a continuation opens on: a frame of the previous take. */
async function tailFrame(video: string, from: number): Promise<string> {
  const info = await mediaInfo(video).catch(() => null)
  const at = Math.min(from / FPS, info?.duration ? Math.max(0, info.duration - 0.05) : from / FPS)
  const [frame] = await mediaOp('video.frames', { src: video, at: [info && at >= info.duration - 0.1 ? 'last' : at] })
  return frame
}

/** One take on the video model: from a first frame (or the end of the previous take), towards a last frame, or from references. */
export async function takeGraph(c: Continue): Promise<Built> {
  const first = c.tail ? await tailFrame(c.tail.video, c.tail.from) : c.first
  const refs = first ? [] : c.refs ?? []
  const images = first ? (c.last ? [first, c.last] : [first]) : refs
  const mode = first ? (c.last ? 'flf' : 'i2v') : refs.length ? 'ref' : 't2v'
  const named = refs.length ? `${refs.map((_, i) => `<Picture ${i + 1}>`).join(', ')} show who and what is in the video; keep them exactly. ` : ''
  return {
    task: {
      kind: 'video',
      model: realModel(c.model),
      params: { prompt: [c.tail ? CONTINUE : '', named + c.prompt].filter(Boolean).join('\n'), mode, images, videos: [], audios: [], width: c.width, height: c.height, seconds: c.frames / FPS, resolution: undefined },
      ...(c.audio ? { post: { trim: { start: 0, end: c.frames / FPS } } } : {}),
    },
  }
}

export interface Part { file: string; skip: number; frames: number }

/**
 * Joins the takes on the timeline: each part plays its planned length; a take the model made longer or shorter is sped to fit,
 * so a keyframe at the end of a take still lands on its time.
 */
export async function joinGraph(parts: Part[], width: number, height: number, sound?: { src: string; duration: number }): Promise<Built> {
  let at = 0
  const video = []
  for (const p of parts) {
    const info = await mediaInfo(p.file).catch(() => null)
    const planned = p.frames / FPS
    const skip = p.skip / FPS
    const actual = info?.duration ? Math.max(0.1, info.duration - skip) : planned
    const speed = Math.abs(actual / planned - 1) > 0.03 ? actual / planned : 1
    video.push({ src: p.file, start: at / FPS, duration: planned, offset: skip, speed, ...(sound && at / FPS < sound.duration ? { muted: true } : {}) })
    at += p.frames
  }
  const audio = sound ? [{ src: sound.src, start: 0, duration: Math.min(sound.duration, at / FPS), offset: 0 }] : []
  const timeline = { width, height, fps: FPS, duration: at / FPS, video, audio }
  return mediaTask('timeline.render', { timeline, prefix: 'long' })
}
