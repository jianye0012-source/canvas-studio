import { ratioOf } from '../../../generation/models'
import { toResolution } from '../../../generation/ops'
import { editBase } from '../../../generation/base'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { mood: { type: 'mood'; refs: string[]; count: number; ratio: string; resolution: string } }
}

export default {
  type: 'mood',
  output: 'image',
  needs: 'image',
  readsPrompt: true,
  async build(op, inputs, extra) {
    const built = await editBase({ image: inputs.images[0], prompt: extra, refs: op.refs, count: op.count, tool: 'mood' })
    return toResolution(built, ratioOf(op.ratio), op.resolution)
  },
} satisfies OpDef<'mood'>
