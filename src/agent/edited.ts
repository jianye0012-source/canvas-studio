import { toolName, type BotMessage } from './bot'
import { currentOutput, type ReelNode } from '../canvas/store'

function parse(text?: string): Record<string, any> | null {
  try { return JSON.parse(text ?? '') } catch { return null }
}

export function editedIds(m: BotMessage): string[] {
  const results = new Map(m.blocks.filter((b) => b.type === 'tool_result' && b.id).map((b) => [b.id, b]))
  const ids: string[] = []
  for (const b of m.blocks) {
    if (b.type !== 'tool_use') continue
    const result = b.id ? results.get(b.id) : undefined
    if (result?.status === 'error') continue
    const out = parse(result?.text)
    const input = b.input ?? {}
    const name = toolName(b.name)
    if (['add_node', 'apply_tool', 'create_script', 'group_nodes', 'subjects'].includes(name) && out?.id) ids.push(String(out.id))
    if (['update_node', 'edit_timeline', 'write_screenplay', 'add_subtitles', 'add_transition'].includes(name) && input.id) ids.push(String(input.id))
    if (name === 'run_nodes' && Array.isArray(out?.started)) ids.push(...out.started)
    if (name === 'script_action') ids.push(...(out?.created ?? []))
    if (name === 'director_apply' && out?.target_node) ids.push(String(out.target_node))
    if (name === 'assemble_cut' && out?.id) ids.push(String(out.id))
    if (name === 'extract_frames') ids.push(...(out?.frames ?? []).map((f: { id: string }) => f.id))
  }
  return [...new Set(ids)]
}

export const chatIds = (messages: BotMessage[]) => [...new Set(messages.filter((m) => m.role === 'assistant').flatMap(editedIds))]

export function resultNodes(ids: string[], nodes: ReelNode[]): ReelNode[] {
  return ids.flatMap((id) => {
    const n = nodes.find((x) => x.id === id)
    return n && (n.type === 'image' || n.type === 'video' || n.type === 'audio') && currentOutput(n) ? [n] : []
  })
}
