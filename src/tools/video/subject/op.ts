import { removeGraph } from '../removeObject'
import { subjectGraph } from '../subjectVace'
import type { Box } from '../videoOps'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps {
    subjectEdit: {
      type: 'subjectEdit'
      marks: { points: [number, number][]; box?: Box; mask?: string; text: string; image?: string }[]
      remove?: boolean
    }
  }
}

/** Remove the marked subjects (LTX 2.3), or replace each with a picture (Wan VACE). Modifying a subject is the clip edit. */
export default {
  type: 'subjectEdit',
  output: 'video',
  needs: 'video',
  build: (op, inputs) => (op.remove ? removeGraph(inputs.videos[0], op.marks, 'Remove the marked object.') : subjectGraph(inputs.videos[0], op)),
} satisfies OpDef<'subjectEdit'>
