import { useProgress } from '../../generation/progress'
import { currentOutput, isEdit, nodeById, useReel, type ReelNode } from '../../canvas/store'
import { nodeOf, TEXT_LIMIT, type Args } from '../command'

/** The error the agent sees: the short line and the machine's own text, which tells it what went wrong. */
const errorOf = (n: ReelNode) => (n.data.errorDetail ? `${n.data.error} (${n.data.errorDetail})` : n.data.error)

const POLL_MS = 1000

/** A smart edit's own state: its export running, the node its last export landed in, or not exported yet. */
function editStatus(n: ReelNode) {
  const { job } = n.data
  if (job) return { id: n.id, status: 'exporting', progress: useProgress.getState()[job.id], result_node: job.target }
  if (n.data.error) return { id: n.id, status: 'error', error: errorOf(n) }
  const { nodes, edges } = useReel.getState()
  const linked = edges.filter((e) => e.source === n.id).map((e) => nodes.find((x) => x.id === e.target)).filter((x) => x?.type === 'video' && currentOutput(x)).pop()
  const out = (isEdit(n) && n.data.exported ? nodeById(n.data.exported) : undefined) ?? linked
  const file = out && currentOutput(out)
  if (out && file) return { id: n.id, status: 'done', exported: true, result_node: out.id, result_name: out.data.name, output: file }
  return { id: n.id, status: 'idle', exported: false, note: 'cut but not exported; run_nodes on this edit exports it into a new video node' }
}

function status(n: ReelNode | undefined) {
  if (!n) return { status: 'missing' }
  if (isEdit(n)) return editStatus(n)
  if (n.data.job) return { id: n.id, status: 'running', progress: useProgress.getState()[n.data.job.id] }
  if (n.data.error) return { id: n.id, status: 'error', error: errorOf(n) }
  if (n.type === 'text') return { id: n.id, status: 'done', text: n.data.text.slice(0, TEXT_LIMIT), text_length: n.data.text.length > TEXT_LIMIT ? n.data.text.length : undefined }
  if (n.type === 'script') return { id: n.id, status: n.data.script ? 'done' : 'idle', shots: n.data.script?.shots.length }
  return { id: n.id, status: n.data.outputs.length ? 'done' : 'idle', outputs: n.data.outputs.slice(0, 4) }
}

export default async (args: Args) => {
  const ids: string[] = (args.ids ?? []).map((id: string) => nodeOf(id).id)
  const deadline = Date.now() + (Number(args.timeout_s) || 170) * 1000
  const busy = () => ids.some((id) => nodeById(id)?.data.job)
  while (busy() && Date.now() < deadline) await new Promise((r) => setTimeout(r, POLL_MS))
  return { status: busy() ? 'running' : 'done', nodes: ids.map((id) => status(nodeById(id))) }
}
