import { editBase } from '../../../generation/base'
import { finishImage } from '../../../generation/finish'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { cutout: { type: 'cutout' } }
}

const CUTOUT = 'Cut out the main subject: keep it exactly as it is (shape, colours, details, edges, hair) and remove everything around it.'

/** Cut-out: the editing model isolates the subject; the background comes back transparent (alpha or a keyed green screen). */
export default {
  type: 'cutout',
  output: 'image',
  needs: 'image',
  async build(_, inputs) {
    const built = await editBase({ image: inputs.images[0], prompt: CUTOUT, tool: 'cutout' })
    return finishImage(built, { background: 'transparent', ratio: 'auto', quality: 'standard', resolution: '1K', count: 1 })
  },
  agent: { name: 'cutout', params: () => ({ type: 'cutout' }) },
} satisfies OpDef<'cutout'>
