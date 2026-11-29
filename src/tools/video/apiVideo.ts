import { mediaOp } from '../../platform/gateway/tasks'
import { mediaInfo } from '../../platform/mediaInfo'
import { defineChain } from '../../generation/chains'
import { chained, mediaTask, type Built } from '../../generation/ops'
import { realModel } from '../../generation/modelRef'
import { detectBoxes } from '../../platform/vision'
import type { ReelNode } from '../../canvas/store'

/**
 * Video tools on cloud models: a new piece of a clip is filmed by the video model from a frame of the source (image to video), and
 * cut back into the source on the local timeline. ComfyReel did these with MiniMax H3 guide frames and Wan VACE on the GPU.
 */

export type Box = [number, number, number, number]

/** A still of the video at `seconds` (or its last frame). */
export async function frameAt(video: string, seconds: number | 'last' | 'first'): Promise<string> {
  const [frame] = await mediaOp('video.frames', { src: video, at: [seconds] })
  return frame
}

export interface ClipSpec { from: number | 'last'; prompt: string; seconds: number; last?: number; model?: string }

/** A span of the source [from, seconds] (0 seconds: to its end), or clip `clip` with its first `skip` seconds left out. */
export type Piece = [number, number] | { clip: number; seconds: number; skip?: number }

interface SplicePlan { video: string; clips: ClipSpec[]; pieces: Piece[] | null; sound: boolean; width: number; height: number; length: number }

const KIND = 'splice'
const ONE_FRAME = 1 / 24

/** Films each clip, then (with pieces) cuts the clips into the source; `sound` keeps the source's track under the whole result. */
export async function spliceChain(video: string, clips: ClipSpec[], pieces: Piece[] | null, sound = false): Promise<Built> {
  const info = await mediaInfo(video)
  const plan: SplicePlan = { video, clips, pieces, sound: sound && info.audio, width: info.width, height: info.height, length: info.duration }
  return chained({ kind: KIND, steps: clips.length + (pieces ? 1 : 0), data: plan })
}

async function clipStep(plan: SplicePlan, clip: ClipSpec): Promise<Built> {
  const first = await frameAt(plan.video, clip.from)
  const last = clip.last !== undefined ? await frameAt(plan.video, clip.last) : null
  return {
    task: {
      kind: 'video',
      model: realModel(clip.model),
      params: { prompt: clip.prompt, mode: last ? 'flf' : 'i2v', images: last ? [first, last] : [first], videos: [], audios: [], width: plan.width, height: plan.height, seconds: clip.seconds },
      post: { trim: { start: 0, end: clip.seconds } },
    },
  }
}

function joinStep(plan: SplicePlan, done: string[][]): Built {
  let at = 0
  const video = plan.pieces!.map((p) => {
    const item = Array.isArray(p)
      ? { src: plan.video, start: at, duration: p[1] || plan.length - p[0], offset: p[0] }
      : { src: done[p.clip][0], start: at, duration: p.seconds - (p.skip ?? ONE_FRAME), offset: p.skip ?? ONE_FRAME }
    at += item.duration
    return { ...item, fit: 'cover' as const, ...(plan.sound ? { muted: true } : {}) }
  })
  const audio = plan.sound ? [{ src: plan.video, start: 0, offset: 0, duration: Math.min(at, plan.length) }] : []
  return mediaTask('timeline.render', { timeline: { width: plan.width, height: plan.height, fps: 30, duration: at, video, audio }, prefix: 'video' })
}

defineChain(KIND, {
  async step(_node: ReelNode, chain, index, done) {
    const plan = chain.data as SplicePlan
    return index < plan.clips.length ? clipStep(plan, plan.clips[index]) : joinStep(plan, done)
  },
})

/** Boxes (fractions of the frame) around what the text names, on a frame of the video. */
export async function boxesIn(video: string, what: string, at = 0.5): Promise<Box[]> {
  const info = await mediaInfo(video)
  const frame = await frameAt(video, Math.max(0, info.duration * at))
  const found = await detectBoxes(frame, what, info.width, info.height)
  return found.map(([x0, y0, x1, y1]) => [x0 / info.width, y0 / info.height, (x1 - x0) / info.width, (y1 - y0) / info.height])
}

/** Paints out boxed areas of a video from their surroundings (ffmpeg delogo): fine for captions, logos and small still objects. */
export function delogoTask(video: string, boxes: Box[], grow = 0.01): Built {
  const rects = boxes.map(([x, y, w, h]) => ({ x: Math.max(0, x - grow), y: Math.max(0, y - grow), w: Math.min(1, w + 2 * grow), h: Math.min(1, h + 2 * grow) }))
  return mediaTask('video.delogo', { src: video, boxes: rects })
}

/**
 * A clip changed as its edited reference frame shows: the video model films it again from that frame, with the instruction,
 * and the source's sound goes back under it. Models that take a source video get it as well.
 */
export async function editedClip(video: string, edited: string, prompt: string, model?: string): Promise<Built> {
  const info = await mediaInfo(video)
  return {
    task: {
      kind: 'video',
      model: realModel(model),
      params: { prompt, mode: 'edit', images: [edited], videos: [video], audios: [], width: info.width, height: info.height, seconds: info.duration },
      post: { trim: { start: 0, end: info.duration }, ...(info.audio ? { soundtrack: { src: video } } : {}) },
    },
  }
}
