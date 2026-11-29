import { editBase } from '../../../generation/base'
import { MODELS } from '../../../generation/models'
import { mediaTask, tasksOf } from '../../../generation/ops'
import { imageDims } from '../../../platform/media'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { upscale: { type: 'upscale'; factor: 2 | 4 | 6; image?: string; local?: boolean } }
}

const UPSCALE = 'Render this exact picture at a higher resolution: same composition, content, colours and faces; restore fine detail and sharp edges, no new elements.'

/** Upscale: the image model redraws at a higher resolution when one can edit; otherwise (or when asked) a local Lanczos scale with sharpening. */
export default {
  type: 'upscale',
  output: 'image',
  needs: 'image',
  async build(op, inputs) {
    const source = op.image ?? inputs.images[0]
    const [w, h] = await imageDims(source)
    const size: [number, number] = [Math.round(w * op.factor), Math.round(h * op.factor)]
    if (op.local || !MODELS.some((m) => m.caps.includes('image-edit'))) return mediaTask('image.scale', { src: source, factor: op.factor })
    const built = await editBase({ image: source, prompt: UPSCALE, size, tool: 'upscale' })
    const resolution = Math.max(...size) > 3000 ? '4K' : '2K'
    return { task: tasksOf(built).map((t) => ({ ...t, params: { ...t.params, resolution }, post: { fit: { width: size[0], height: size[1], mode: 'stretch' as const } } })) }
  },
  agent: { name: 'upscale', params: (p) => ({ type: 'upscale', factor: Number(p.factor) === 4 ? 4 : 2 }) },
} satisfies OpDef<'upscale'>
