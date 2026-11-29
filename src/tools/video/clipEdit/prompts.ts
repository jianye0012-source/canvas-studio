import { ask } from '../../../platform/llm'
import { fill } from '../../../platform/prompt'
import { fillPrompt, toolPrompt } from '../../../generation/toolPrompts'
import { modifyPrompt } from '../subjectVace'
import wholePrompt from '../prompts/edit-whole.md?raw'
import type { ClipMode, Engine, PartMark } from './plan'

/** Wan VACE and custom workflows read what a changed area shows now: {0} is that, in English when an agent described it. */
export const AREA_PROMPT = '{0}\nThe camera, light and perspective stay those of the rest of the shot.'

/** MiniMax H3 sees the edited frame as <Picture 1>: {0} is what the marked part or area becomes. */
export const H3_PROMPT = '{0}\nIt looks exactly as in <Picture 1>, the edited frame of this shot, in every frame; the people keep their faces, poses and movement, ' +
  'and nothing outside the marked area changes.'

/**
 * A whole-clip edit on MiniMax H3, in the edit format of its model card: the source is <Video 1>, the edited frame <Picture 1>.
 * {kind}, {what}, {kept}, {changed} and {detail} come from an agent that compares the frame before and after the edit.
 */
export const WHOLE_PROMPT = `subject_definitions:
<Video 1> is the source video for the editing task.
summary: [video editing + {kind}] The target video is an edited version of <Video 1>. {what}
retention_analysis:
fully_preserved: {kept}
changed: {changed}
detailed_description: {detail} <Picture 1> shows the first frame of the target video: match its look, light and colours in every frame.`

const WHOLE_SYSTEM = fill(wholePrompt)
const FIELDS = ['kind', 'what', 'kept', 'changed', 'detail'] as const

/** The fields of the whole-clip prompt; without an agent the instruction stands in for what changes. */
export async function wholeFields(instruction: string, frame: string, edited: string): Promise<Record<(typeof FIELDS)[number], string>> {
  const plain = {
    kind: 'edit', what: instruction, changed: instruction, detail: instruction,
    kept: 'the people, their faces, hair, clothes, poses and every movement; the place and the objects in it; the camera framing and the timing of all motion.',
  }
  try {
    const text = await ask(instruction, WHOLE_SYSTEM, [frame, edited])
    const found = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as Record<string, unknown>
    return Object.fromEntries(FIELDS.map((k) => [k, typeof found[k] === 'string' && found[k] ? String(found[k]).trim() : plain[k]])) as typeof plain
  } catch {
    return plain
  }
}

/** What the model running the apply step is told. */
export function applyPrompt(mode: ClipMode, engine: Engine | 'custom', text: string, look: string | undefined, parts: PartMark[] | undefined): string {
  const said = mode === 'part' && parts?.length ? modifyPrompt(parts) : look || text
  if (engine === 'h3') return fillPrompt(toolPrompt('clipEdit.h3', H3_PROMPT), { 0: said })
  return mode === 'part' ? said : fillPrompt(toolPrompt('clipEdit.area', AREA_PROMPT), { 0: said })
}

export const wholePromptOf = (fields: Record<string, string>) => fillPrompt(toolPrompt('clipEdit.whole', WHOLE_PROMPT), fields)
