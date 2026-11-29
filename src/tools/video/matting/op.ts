import { mattingGraph } from './graph'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { matting: { type: 'matting'; target: string; points: [number, number][]; color?: string; image?: string } }
}

export default {
  type: 'matting',
  output: 'video',
  needs: 'video',
  build: (op, inputs) => mattingGraph(inputs.videos[0], op),
} satisfies OpDef<'matting'>
