import { editBase } from '../../../generation/base'
import { relightPrompt, type Relight } from '../relight'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { relight: { type: 'relight' } & Relight }
}

const REF_NOTE = 'Image 2 only shows the colour and mood of the light to use; take nothing else from it.'

/** Relight on the image-editing model; a light reference is passed as a second image. */
export default {
  type: 'relight',
  output: 'image',
  needs: 'image',
  readsPrompt: true,
  async build(op, inputs, extra) {
    const prompt = [relightPrompt(op, extra), op.ref ? REF_NOTE : ''].filter(Boolean).join('\n')
    return editBase({ image: inputs.images[0], prompt, refs: op.ref ? [op.ref] : [], tool: 'relight' })
  },
  agent: { name: 'relight', params: (p) => ({ type: 'relight', direction: String(p.direction ?? 'left'), tone: String(p.tone ?? 'warm') }) },
} satisfies OpDef<'relight'>
