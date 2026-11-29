import { mediaTask } from '../../../generation/ops'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { speedAudio: { type: 'speedAudio'; rate: number } }
}

export default {
  type: 'speedAudio',
  output: 'audio',
  needs: 'audio',
  build: (op, inputs) => mediaTask('audio.speed', { src: inputs.audios[0], factor: op.rate }),
} satisfies OpDef<'speedAudio'>
