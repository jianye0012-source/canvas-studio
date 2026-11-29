import { inpaintGraph } from '../../../generation/ops'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { inpaint: { type: 'inpaint'; mask: string; refs?: string[]; count?: number; ratio?: string; resolution?: string } }
}

export default {
  type: 'inpaint',
  output: 'image',
  needs: 'image',
  readsPrompt: true,
  build: (op, inputs, extra) => inpaintGraph(inputs.images[0], op, extra),
} satisfies OpDef<'inpaint'>
