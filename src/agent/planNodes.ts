import { canGenerate, notInstalled } from '../generation/generate'
import { run } from '../generation/jobs'
import { isEdit, nodeById, useReel, type ReelNode } from '../canvas/store'
import { mainClips } from '../timeline/model'

export type NodeState = 'missing' | 'running' | 'failed' | 'done' | 'waiting' | 'cut'
export type Pick = 'waiting' | 'image' | 'video' | 'all' | 'none'

export interface PlanRow { id: string; step: string; node?: ReelNode; state: NodeState }

interface StepNodes { title?: string; nodes?: unknown }

export function nodeState(n: ReelNode | undefined): NodeState {
  if (!n) return 'missing'
  if (n.data.job) return 'running'
  if (n.data.error) return 'failed'
  if (isEdit(n)) {
    const { nodes, edges } = useReel.getState()
    const exported = !!n.data.exported || edges.some((e) => e.source === n.id && nodes.find((x) => x.id === e.target)?.data.outputs.length)
    return exported ? 'done' : n.data.timeline && mainClips(n.data.timeline).length ? 'cut' : 'waiting'
  }
  if (n.type === 'script') return n.data.script?.shots.length || n.data.text ? 'done' : 'waiting'
  if (n.type === 'group' || n.type === 'style' || n.type === 'memo') return 'done'
  if (n.type === 'director3d') return n.data.composition || n.data.outputs.length ? 'done' : 'waiting'
  if (n.data.outputs.length || (n.type === 'text' && n.data.text)) return 'done'
  return 'waiting'
}

/** The listed ids that feed another listed node of the same step: inputs of what the step makes, not what it makes. */
function inputsOf(ids: string[]) {
  const { edges } = useReel.getState()
  const listed = new Set(ids)
  return new Set(ids.filter((id) => edges.some((e) => e.source === id && listed.has(e.target))))
}

export function planRows(steps: StepNodes[], nodes: ReelNode[]): PlanRow[] {
  const seen = new Set<string>()
  const rows: PlanRow[] = []
  for (const s of steps) {
    const ids = (Array.isArray(s.nodes) ? s.nodes : []).map(String)
    const inputs = inputsOf(ids)
    for (const id of ids) {
      if (seen.has(id) || inputs.has(id)) continue
      seen.add(id)
      const node = nodes.find((n) => n.id === id)
      rows.push({ id, step: String(s.title ?? ''), node, state: nodeState(node) })
    }
  }
  return rows
}

export function pickRows(rows: PlanRow[], pick: Pick): string[] {
  const live = rows.filter((r) => r.node)
  if (pick === 'none') return []
  if (pick === 'all') return live.map((r) => r.id)
  if (pick === 'waiting') return live.filter((r) => r.state === 'waiting' || r.state === 'failed' || r.state === 'cut').map((r) => r.id)
  return live.filter((r) => r.node!.type === pick).map((r) => r.id)
}

export async function runPicked(ids: string[]): Promise<{ started: string[]; skipped: string[] }> {
  const started: string[] = []
  const skipped: string[] = []
  for (const id of ids) {
    const node = nodeById(id)
    if (node && !node.data.job && !notInstalled(node).length && canGenerate(node)) started.push(id)
    else skipped.push(id)
  }
  await Promise.all(started.map(run))
  return { started, skipped }
}
