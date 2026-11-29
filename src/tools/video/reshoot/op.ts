import { reshootGraph } from '../videoEdit'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  /** `free` shoots each segment anew between its anchored ends instead of keeping the shot it replaces. */
  interface ToolOps { reshoot: { type: 'reshoot'; segments: { start: number; end: number }[]; free?: boolean } }
}

export default {
  type: 'reshoot',
  output: 'video',
  needs: 'video',
  readsPrompt: true,
  build: (op, inputs, extra) => reshootGraph(inputs.videos[0], op, extra),
} satisfies OpDef<'reshoot'>
