import { videoDims } from '../../../platform/media'
import { mediaTask } from '../../../generation/ops'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { videoUpscale: { type: 'videoUpscale'; long: number } }
}

/** Video upscale: a Lanczos scale to the long side asked for, with light sharpening. */
export default {
  type: 'videoUpscale',
  output: 'video',
  needs: 'video',
  async build(op, inputs) {
    const [w, h] = await videoDims(inputs.videos[0])
    const factor = op.long / Math.max(w, h)
    return mediaTask('video.scale', { src: inputs.videos[0], factor: Math.max(1, factor) })
  },
  agent: { name: 'video_upscale', params: (p) => ({ type: 'videoUpscale', long: Number(p.long) || 1920 }) },
} satisfies OpDef<'videoUpscale'>
