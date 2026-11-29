import { timelineGraph } from '../../../timeline/export'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { concat: { type: 'concat' } }
}

export default {
  type: 'concat',
  output: 'video',
  needs: 'video',
  readsPrompt: true,
  build: (_, __, ___, node) => timelineGraph(node),
} satisfies OpDef<'concat', 'video'>
