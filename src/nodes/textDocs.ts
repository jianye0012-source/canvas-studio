import type { XYPosition } from '@xyflow/react'

import { DOC_TYPES, extOf, readDocument } from '../generation/attachment'
import { ask } from '../platform/llm'
import { fill } from '../platform/prompt'
import { nodeById, useReel } from '../canvas/store'
import rewrite from './prompts/rewrite.md?raw'

const DOC_ACCEPT = '.docx,.pdf,.md,.markdown,.txt'
export const TEXT_LIMIT = 20000
const STAGGER = 40

const REWRITE_SYSTEM = fill(rewrite)

export const REWRITES = ['polish', 'shorter', 'longer', 'shots', 'translate'] as const
export type Rewrite = (typeof REWRITES)[number]

export const INSTRUCTIONS: Record<Rewrite, string> = {
  polish: 'Polish the wording: clearer and more vivid, same length and meaning.',
  shorter: 'Cut it to half its length, keeping the key facts and names.',
  longer: 'Expand it to about twice the length with concrete sensory detail.',
  shots: 'Turn it into a numbered list of film shots, one line each: shot size, subject, action, camera.',
  translate: 'Translate it: Chinese becomes English, any other language becomes Simplified Chinese.',
}

export const isDocument = (f: File) => DOC_TYPES.includes(extOf(f.name)) || extOf(f.name) === 'markdown'

export const baseName = (name: string) => name.replace(/\.[^.]+$/, '')

export function pickDocuments(multiple: boolean): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = DOC_ACCEPT
    input.multiple = multiple
    input.onchange = () => resolve([...(input.files ?? [])].filter(isDocument))
    input.oncancel = () => resolve([])
    input.click()
  })
}

export const joined = (current: string, added: string) => (current.trim() ? `${current.trimEnd()}\n\n${added}` : added)

export async function importInto(id: string, file: File): Promise<boolean> {
  const text = await readDocument(file, true)
  const node = nodeById(id)
  if (!node || !text) return false
  useReel.getState().patch(id, { text: joined(node.data.text, text), ...(node.data.text.trim() ? {} : { name: baseName(file.name) }) })
  return text.length >= TEXT_LIMIT
}

export async function placeDocuments(files: File[], at: XYPosition): Promise<string[]> {
  const ids: string[] = []
  for (const [i, file] of files.filter(isDocument).entries()) {
    const text = await readDocument(file, true)
    if (!text) continue
    ids.push(useReel.getState().addNode('text', { x: at.x + i * STAGGER, y: at.y + i * STAGGER }, { text, name: baseName(file.name) }))
  }
  return ids
}

const HAN = /[㐀-鿿]/g

/** "Shorter" with a hard budget: half the text, counted in characters for Chinese and in words otherwise. */
export function halfBudget(text: string): string {
  const words = text.split(/\s+/).filter(Boolean).length
  const han = text.match(HAN)?.length ?? 0
  const [count, unit] = han > words ? [text.replace(/\s/g, '').length, 'characters (not counting spaces)'] : [words, 'words']
  const half = Math.max(1, Math.round(count / 2))
  return `${INSTRUCTIONS.shorter} The text has ${count} ${unit}; aim for about ${half} and never more than ${half}. ` +
    'Drop secondary detail and merge sentences. Count before you answer.'
}

export async function rewriteText(id: string, how: string): Promise<void> {
  const node = nodeById(id)
  if (!node?.data.text.trim()) return
  const instruction = how === 'shorter' ? halfBudget(node.data.text) : (REWRITES as readonly string[]).includes(how) ? INSTRUCTIONS[how as Rewrite] : how
  const out = await ask(`${instruction}\n\nText:\n${node.data.text}`, REWRITE_SYSTEM)
  const now = nodeById(id)
  if (!now || !out.trim() || now.type !== 'text') return
  const versions = now.data.versions ?? []
  useReel.getState().patch(id, { text: out, versions: [...new Set([...versions, now.data.text, out])] })
}
