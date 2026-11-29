import { mediaTask } from '../../../generation/ops'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { extractAudio: { type: 'extractAudio' } }
}

export default {
  type: 'extractAudio',
  output: 'audio',
  needs: 'video',
  build: (_, inputs) => mediaTask('video.extract-audio', { src: inputs.videos[0] }),
  agent: { name: 'extract_audio', params: () => ({ type: 'extractAudio' }) },
} satisfies OpDef<'extractAudio'>
