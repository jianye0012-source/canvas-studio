import { editBase } from '../../../generation/base'
import { fillPrompt, toolPrompt } from '../../../generation/toolPrompts'
import { REPLACE_TEXT_PROMPT } from '../prompts'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { replaceText: { type: 'replaceText'; edits: [string, string][] } }
}

export default {
  type: 'replaceText',
  output: 'image',
  needs: 'image',
  build: (op, inputs) => {
    const changes = op.edits.map(([from, to]) => `the text "${from}" to "${to}"`).join(', and ')
    const prompt = fillPrompt(toolPrompt('text', REPLACE_TEXT_PROMPT), { 0: changes })
    return editBase({ image: inputs.images[0], prompt, tool: 'text' })
  },
  agent: { name: 'replace_text', params: (p) => ({ type: 'replaceText', edits: [[String(p.from ?? ''), String(p.to ?? '')]] }) },
} satisfies OpDef<'replaceText'>
