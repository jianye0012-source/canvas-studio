import { cropVideoGraph } from '../videoEdit'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { cropVideo: { type: 'cropVideo'; x: number; y: number; w: number; h: number } }
}

export default {
  type: 'cropVideo',
  output: 'video',
  needs: 'video',
  build: (op, inputs) => cropVideoGraph(inputs.videos[0], op),
} satisfies OpDef<'cropVideo'>
