import { mediaTask } from '../../../generation/ops'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { trimVideo: { type: 'trimVideo'; start: number; duration: number } }
}

export default {
  type: 'trimVideo',
  output: 'video',
  needs: 'video',
  build: (op, inputs) => mediaTask('video.trim', { src: inputs.videos[0], start: op.start, end: op.start + op.duration }),
  agent: { name: 'trim_video', params: (p) => ({ type: 'trimVideo', start: Number(p.start) || 0, duration: Number(p.duration) || 0 }) },
} satisfies OpDef<'trimVideo'>
