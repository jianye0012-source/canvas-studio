import { videoSwitchGraph } from '../videoSwitch'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { videoSwitch: { type: 'videoSwitch'; images: string[]; text: string; control: 'depth' | 'pose' } }
}

export default {
  type: 'videoSwitch',
  output: 'video',
  needs: 'video',
  build: (op, inputs) => videoSwitchGraph(inputs.videos[0], op),
} satisfies OpDef<'videoSwitch'>
