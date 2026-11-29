import { t } from '../platform/i18n'
import { ask } from '../platform/llm'
import { fill } from '../platform/prompt'
import { nodeById, useReel, type ReelNode } from '../canvas/store'
import batch from './prompts/batch-optimize.md?raw'

export interface Draft { id: string; name: string; before: string; after: string }

const BATCH = fill(batch)

export const optimizable = (n: ReelNode) => (n.type === 'image' || n.type === 'video') && !n.data.op && !!n.data.prompt.trim()

export async function optimizeAll(nodes: ReelNode[], system: string): Promise<Draft[]> {
  const text = await ask(JSON.stringify(nodes.map((n) => ({ id: n.id, prompt: n.data.prompt.trim() }))), `${system}\n\n${BATCH}`)
  const list: { id: string; prompt: string }[] = JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1))
  return nodes.flatMap((n) => {
    const after = list.find((p) => p.id === n.id)?.prompt?.trim()
    return after ? [{ id: n.id, name: n.data.name, before: n.data.prompt, after }] : []
  })
}

export function applyDraft(d: Draft): string | null {
  if (!nodeById(d.id)) return t('bo.targetMissing', d.name)
  useReel.getState().patch(d.id, { prompt: d.after })
  return null
}

export function restoreDraft(d: Draft): string | null {
  const node = nodeById(d.id)
  if (!node) return t('bo.targetMissing', d.name)
  if (node.data.prompt !== d.after) return t('bo.restoreConflict')
  useReel.getState().patch(d.id, { prompt: d.before })
  return null
}
