import { maskedEdit, withPost } from '../../../generation/ops'
import { toolPrompt } from '../../../generation/toolPrompts'
import { ERASE_PROMPT } from '../prompts'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { moveObject: { type: 'moveObject'; hole: string; layer: string; mask?: string; refs?: string[] } }
}

/** Move an object: the hole it leaves is filled by the editing model, then the object (a transparent layer) is laid at its new place. */
export default {
  type: 'moveObject',
  output: 'image',
  needs: 'image',
  readsPrompt: true,
  async build(op, inputs, extra) {
    const image = inputs.images[0]
    const filled = await maskedEdit(image, op.hole, op.refs ?? [], 1, [toolPrompt('eraseQwen', ERASE_PROMPT), extra].filter(Boolean).join('\n'), 'element')
    return withPost(filled, { overlay: { src: op.layer } })
  },
} satisfies OpDef<'moveObject'>
