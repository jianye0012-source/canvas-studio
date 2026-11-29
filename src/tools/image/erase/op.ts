import { imageDims } from '../../../platform/media'
import { aspectOf, maskedEdit, toResolution } from '../../../generation/ops'
import { fillPrompt, toolPrompt } from '../../../generation/toolPrompts'
import { ERASE_PROMPT, ERASE_TARGET_PROMPT, ERASE_TRACES_PROMPT } from '../prompts'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { erase: { type: 'erase'; mask: string; model?: 'qwen' | 'lama'; ratio?: string; resolution?: string; count?: number; target?: string; traces?: boolean } }
}

const erasePrompt = (target?: string, traces?: boolean) => (traces ? toolPrompt('eraseQwen.traces', ERASE_TRACES_PROMPT)
  : target ? fillPrompt(toolPrompt('eraseQwen.target', ERASE_TARGET_PROMPT), { 0: target }) : toolPrompt('eraseQwen', ERASE_PROMPT))

/** Erase: the image-editing model redraws the marked area without the object; only that area is pasted back. */
export default {
  type: 'erase',
  output: 'image',
  needs: 'image',
  async build(op, inputs) {
    const image = inputs.images[0]
    const built = await maskedEdit(image, op.mask, [], op.count ?? 1, erasePrompt(op.target, op.traces), 'eraseQwen')
    if (!op.resolution) return built
    const [w, h] = await imageDims(image)
    return toResolution(built, aspectOf(op.ratio, w, h), op.resolution)
  },
} satisfies OpDef<'erase'>
