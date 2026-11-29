import { mediaTask } from '../../../generation/ops'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { muteVideo: { type: 'muteVideo' } }
}

export default {
  type: 'muteVideo',
  output: 'video',
  needs: 'video',
  build: (_, inputs) => mediaTask('video.mute', { src: inputs.videos[0] }),
  agent: { name: 'mute_video', params: () => ({ type: 'muteVideo' }) },
} satisfies OpDef<'muteVideo'>
