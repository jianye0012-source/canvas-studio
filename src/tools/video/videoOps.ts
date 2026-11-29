import type { Built } from '../../generation/ops'
import { mediaTask, tasksOf } from '../../generation/ops'
import type { Op } from '../ops'

export type Box = [number, number, number, number]

/**
 * The motion of a clip, for steering a video. ComfyReel turned it into a depth or pose video with local models; the clip itself is
 * kept here and handed to the video model as a motion reference.
 */
export async function motionGraph(video: string, _op: Extract<Op, { type: 'motion' }>): Promise<Built> {
  return mediaTask('video.trim', { src: video, start: 0 })
}

const FOLLOW = 'Follow the motion, poses and camera movement of the reference video.'

/** Hands a motion control clip to the video model as a reference video. */
export function withControl(built: Built, control: string, _strength = 1): Built {
  return { ...built, task: tasksOf(built).map((t) => (t.kind === 'video' ? { ...t, params: { ...t.params, videos: [control, ...((t.params.videos as string[]) ?? [])], prompt: `${t.params.prompt ?? ''}\n${FOLLOW}` } } : t)) }
}
