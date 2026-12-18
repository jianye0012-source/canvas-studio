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

export function removePrompt(marks: { text: string }[]): string {
  const names = marks.map((m) => m.text.trim()).filter(Boolean)
  return names.length ? `Remove the ${names.join(' and the ')}.` : 'Remove the marked object.'
}

/** Remove the marked subjects (LTX 2.3), or replace each with a picture (Wan VACE). Modifying a subject is the clip edit. */
export default {
  type: 'subjectEdit',
  output: 'video',
  needs: 'video',
  build: (op, inputs) => (op.remove ? removeGraph(inputs.videos[0], op.marks, removePrompt(op.marks)) : subjectGraph(inputs.videos[0], op)),
} satisfies OpDef<'subjectEdit'>
