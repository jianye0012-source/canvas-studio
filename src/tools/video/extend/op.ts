import { extendGraph } from '../videoEdit'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { extend: { type: 'extend'; seconds: number; join: boolean; until?: number } }
}

export default {
  type: 'extend',
  output: 'video',
  needs: 'video',
  readsPrompt: true,
  build: (op, inputs, extra) => extendGraph(inputs.videos[0], op, extra),
} satisfies OpDef<'extend'>
