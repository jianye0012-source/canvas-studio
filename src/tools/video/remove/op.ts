import { removeTarget } from '../removeObject'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { removeObject: { type: 'removeObject'; target: string } }
}

export default {
  type: 'removeObject',
  output: 'video',
  needs: 'video',
  build: (op, inputs) => removeTarget(inputs.videos[0], op.target),
  agent: { name: 'remove_object', params: (p) => ({ type: 'removeObject', target: String(p.target ?? '') }) },
} satisfies OpDef<'removeObject'>
