import { finishImage } from '../../../generation/finish'
import { editBase, t2iBase } from '../../../generation/base'
import { imageSize } from '../../../generation/size'
import { CUTOUT_PROMPT_ID, scenePrompt, SCENES } from '../../../generation/scenes'
import { toolPrompt } from '../../../generation/toolPrompts'
import { CUTOUT_BACKDROP_PROMPT } from '../prompts'
import { isCutout } from './cutout'
import type { Need } from '../../../generation/generate'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { scene: { type: 'scene'; scene: string } }
}

const NEEDS: Record<string, Need> = {
  storyboard: 'prompt',
  blocking_storyboard: 'prompt',
  continuous_storyboard_grid_25: 'promptOrImage',
  multi_camera_grid_9: 'image',
  cinematic_lighting_correction: 'image',
  frame_prediction_plus_3s: 'image',
  frame_prediction_minus_5s: 'image',
}

export default {
  type: 'scene',
  output: 'image',
  needs: null,
  readsPrompt: true,
  missing(op, inputs, typed) {
    const need = NEEDS[op.scene] ?? (SCENES[op.scene].text ? null : 'image')
    if (need === 'prompt') return typed ? null : need
    if (need === 'image') return inputs.images.length ? null : need
    if (need === 'promptOrImage') return typed || inputs.images.length ? null : need
    return null
  },
  async build(op, inputs, extra, node) {
    const image = inputs.images[0]
    const { settings } = node.data
    const size = imageSize({ ...settings, size: undefined })
    // completing a picture keeps its own aspect and size
    const completion = op.scene === 'scene_completion'
    const prompt = completion && image && await isCutout(image)
      ? toolPrompt(CUTOUT_PROMPT_ID, CUTOUT_BACKDROP_PROMPT).replace('{p}', extra ? `Additional request: ${extra}` : '').trim()
      : scenePrompt(op.scene, !!image, extra)
    const built = image
      ? await editBase({ image, prompt, size: completion ? undefined : size, tool: 'scene' })
      : await t2iBase({ prompt: scenePrompt(op.scene, false, extra), size, tool: 'sceneText' })
    return finishImage(built, { ...settings, ...(completion ? { resolution: undefined } : {}), background: undefined })
  },
  agent: { name: 'scene', params: (p) => ({ type: 'scene', scene: String(p.scene) }) },
} satisfies OpDef<'scene', 'image'>
