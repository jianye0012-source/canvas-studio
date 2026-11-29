import { imageDims } from '../../../platform/media'
import { ratioOf } from '../../../generation/models'
import { toResolution, withPost } from '../../../generation/ops'
import { editBase } from '../../../generation/base'
import { mediaOp } from '../../../platform/gateway/tasks'
import type { OpDef } from '../../ops'
export interface Pads { left: number; top: number; right: number; bottom: number }

declare module '../../ops' {
  interface ToolOps { outpaint: { type: 'outpaint'; ratio?: string; pads?: Pads; aspect?: number; resolution?: string; count?: number } }
}

export const pixelPads = (pads: Pads, width: number): Pads => ({
  top: Math.round(pads.top * width), right: Math.round(pads.right * width), bottom: Math.round(pads.bottom * width), left: Math.round(pads.left * width),
})

export const grows = (p: Pads) => p.top + p.right + p.bottom + p.left > 0

function centerPads(w: number, h: number, target: number): Pads {
  const [tw, th] = w / h < target ? [Math.round(h * target), h] : [w, Math.round(w / target)]
  const padX = Math.max(0, tw - w)
  const padY = Math.max(0, th - h)
  return { left: Math.floor(padX / 2), right: Math.ceil(padX / 2), top: Math.floor(padY / 2), bottom: Math.ceil(padY / 2) }
}

const OUTPAINT = 'The grey border is empty canvas around the picture: paint it so the scene continues naturally past the edges, matching perspective, light, colour and style. Keep the original picture in the middle exactly as it is.'

/** Outpaint: the picture is padded locally, the editing model paints the new border, and the original stays untouched in the middle. */
export default {
  type: 'outpaint',
  output: 'image',
  needs: 'image',
  readsPrompt: true,
  async build(op, inputs, extra) {
    const image = inputs.images[0]
    const [w, h] = await imageDims(image)
    const pads = op.pads ?? centerPads(w, h, ratioOf(op.ratio ?? '16:9'))
    const count = op.count ?? 1
    const aspect = op.aspect ?? (w + pads.left + pads.right) / (h + pads.top + pads.bottom)
    const [padded, mask] = await mediaOp('image.pad', { src: image, ...pads, color: 'gray' })
    const built = withPost(await editBase({ image: padded, prompt: [OUTPAINT, extra].filter(Boolean).join('\n'), count, tool: 'outpaint' }), { composite: { base: padded, mask, feather: 24 } })
    return op.resolution ? toResolution(built, aspect, op.resolution) : built
  },
  agent: { name: 'outpaint', params: (p) => ({ type: 'outpaint', ratio: String(p.ratio ?? '16:9') }) },
} satisfies OpDef<'outpaint'>
