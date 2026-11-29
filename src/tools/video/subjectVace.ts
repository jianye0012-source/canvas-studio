import { videoDims } from '../../platform/media'
import type { Built } from '../../generation/ops'
import type { Op } from '../ops'
import type { Box } from './videoOps'
import { fillPrompt, toolPrompt } from '../../generation/toolPrompts'
import { editedClip, frameAt } from './apiVideo'
import { editBase } from '../../generation/base'
import { defineChain } from '../../generation/chains'
import { chained } from '../../generation/ops'
import type { ReelNode } from '../../canvas/store'

/** Feature name the menus check; subject replacement runs on the video model now. */
export const VACE = 'subject-vace'

export const NOUN_THRESHOLD = 0.3

export type SubjectMark = Extract<Op, { type: 'subjectEdit' }>['marks'][number]
/** A mark with what it becomes: `noun` names the part, `look` its new look in English. */
export interface ToldMark { points: [number, number][]; box?: Box; text: string; noun?: string; look?: string }

const ROWS = ['top', 'middle', 'bottom']
const COLS = ['left', 'center', 'right']

function where(m: Pick<ToldMark, 'points' | 'box'>): string {
  const [cx, cy] = m.box ? [m.box[0] + m.box[2] / 2, m.box[1] + m.box[3] / 2] : m.points.length ? m.points[0] : [0.5, 0.5]
  const [row, col] = [ROWS[Math.min(2, Math.floor(cy * 3))], COLS[Math.min(2, Math.floor(cx * 3))]]
  return row === 'middle' && col === 'center' ? 'the center' : `the ${row} ${col}`
}

/**
 * What Wan VACE is told for a modified part: {0} is what each part becomes, in English when an agent read the instruction, else the
 * instruction itself; {1} the part. The result alone, not the instruction: "把灰色西装外套改成红色皮夹克" next to its English look left
 * grey panels in the red jacket in 1 of 2 seeds on Spark2, the look alone gave an all-red jacket in 3 of 3 and kept the bag strap over it.
 */
export const MODIFY_PROMPT = '{0}\nThe {1} keeps its shape, folds and movement; anything lying over it, such as a strap or a hand, stays as it is.'

/** What one mark's part or area becomes. */
function result(m: ToldMark): string {
  if (!m.look) return m.text
  return m.noun ? `The ${m.noun} is now ${m.look}, the same colour all over it.` : m.look
}

/** One line per mark, each tied to its place in the frame when there are several. */
export function modifyPrompt(marks: ToldMark[]): string {
  const told = marks.filter((m) => m.text)
  const said = told.length === 1 ? result(told[0]) : told.map((m) => `At ${where(m)}: ${result(m)}`).join('\n')
  const nouns = [...new Set(told.map((m) => m.noun).filter(Boolean))]
  return fillPrompt(toolPrompt('subjectModify', MODIFY_PROMPT), { 0: said, 1: nouns.length ? nouns.join(' and ') : 'subject' })
}

const REPLACE = 'The subject from the reference image, matching the original pose, motion, lighting and perspective.'

const REPLACE_NOTE = 'Replace the marked subject with the subject of the reference picture; keep the pose, motion, lighting and perspective of the original.'

interface SubjectPlan { video: string; frame: string; refs: string[]; prompt: string }

const KIND = 'subjectReplace'

/** Replace marked subjects with pictures: the first frame is edited with the references, then the clip is filmed again from it. */
export async function subjectGraph(video: string, op: Extract<Op, { type: 'subjectEdit' }>): Promise<Built> {
  await videoDims(video)
  const refs = op.marks.flatMap((m) => (m.image ? [m.image] : []))
  const told = op.marks.map((m) => `${m.text || 'the subject'} at ${where(m)}`).join('; ')
  const prompt = [REPLACE, REPLACE_NOTE, told].filter(Boolean).join('\n')
  const plan: SubjectPlan = { video, frame: await frameAt(video, 'first'), refs, prompt }
  return chained({ kind: KIND, steps: 2, data: plan })
}

defineChain(KIND, {
  async step(_node: ReelNode, chain, index, done) {
    const plan = chain.data as SubjectPlan
    if (index === 0) return editBase({ image: plan.frame, prompt: plan.prompt, refs: plan.refs, tool: 'subject' })
    return editedClip(plan.video, done[0][0], plan.prompt)
  },
})

