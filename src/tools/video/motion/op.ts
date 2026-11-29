import { motionGraph } from '../videoOps'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { motion: { type: 'motion'; kind: 'depth' | 'pose'; size: 480 | 720 } }
}

export default {
  type: 'motion',
  output: 'video',
  needs: 'video',
  build: (op, inputs) => motionGraph(inputs.videos[0], op),
} satisfies OpDef<'motion'>
