import { editBase } from '../../../generation/base'
import { maskedEdit } from '../../../generation/ops'
import { toolPrompt } from '../../../generation/toolPrompts'
import { MOCKUP_PROMPT } from '../prompts'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { mockup: { type: 'mockup'; baked: string; mask?: string } }
}

export default {
  type: 'mockup',
  output: 'image',
  needs: 'image',
  readsPrompt: true,
  build(op, _, extra) {
    const prompt = `${toolPrompt('mockup', MOCKUP_PROMPT)} ${extra}`.trim()
    // with the design's area known, the blended result is pasted back only there, so the design cannot spread onto nearby parts
    return op.mask ? maskedEdit(op.baked, op.mask, [], 1, prompt, 'mockup') : editBase({ image: op.baked, prompt, tool: 'mockup' })
  },
} satisfies OpDef<'mockup'>
