import { editBase, t2iBase } from '../../../generation/base'
import { toolPrompt } from '../../../generation/toolPrompts'
import { PANORAMA_IMAGE_PROMPT, PANORAMA_PROMPT } from '../prompts'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { panorama: { type: 'panorama' } }
}

const SIZE: [number, number] = [2048, 1024]

export default {
  type: 'panorama',
  output: 'image',
  needs: null,
  readsPrompt: true,
  async build(_, inputs, extra) {
    const image = inputs.images[0]
    const base = image ? toolPrompt('panorama', PANORAMA_IMAGE_PROMPT) : toolPrompt('panoramaText', PANORAMA_PROMPT)
    const prompt = `${base} ${extra}`.trim()
    const built = image
      ? await editBase({ image, prompt, size: SIZE, tool: 'panorama' })
      : await t2iBase({ prompt, size: SIZE, tool: 'panoramaText' })
    return { task: built.task.map((t) => ({ ...t, params: { ...t.params, ratio: '2:1' }, post: { fit: { width: SIZE[0], height: SIZE[1], mode: 'cover' as const } } })) }
  },
  agent: { name: 'panorama', params: () => ({ type: 'panorama' }) },
} satisfies OpDef<'panorama'>
