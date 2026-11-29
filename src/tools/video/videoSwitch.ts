import type { Built } from '../../generation/ops'
import type { Op } from '../ops'

const MOTION = 'The character from the reference image performing the same motion, pose and camera movement as the reference video.'

/** Swaps the character of a clip for the one in the pictures: a reference video on the video model. */
export async function videoSwitchGraph(video: string, op: Extract<Op, { type: 'videoSwitch' }>): Promise<Built> {
  return { task: { kind: 'video', params: { prompt: op.text || MOTION, mode: 'ref', images: op.images, videos: [video], audios: [], seconds: 5 } } }
}
