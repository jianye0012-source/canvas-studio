import { mediaTask } from '../../../generation/ops'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { trimAudio: { type: 'trimAudio'; start: number; duration: number } }
}

export default {
  type: 'trimAudio',
  output: 'audio',
  needs: 'audio',
  build: (op, inputs) => mediaTask('audio.trim', { src: inputs.audios[0], start: op.start, end: op.start + op.duration }),
} satisfies OpDef<'trimAudio'>
