import { nodeById } from '../canvas/store'
import { cancel } from '../generation/jobs'

/** Nodes each agent chat's commands touched (node id → when), so stopping the turn cancels the jobs it (and its sub-agents) started. */
const touched = new Map<string, Map<string, number>>()

/** Every existing node id named anywhere in a command's arguments or result. */
function nodeIds(value: unknown, out = new Set<string>()): Set<string> {
  if (typeof value === 'string') {
    if (nodeById(value)) out.add(value)
  } else if (Array.isArray(value)) {
    for (const v of value) nodeIds(v, out)
  } else if (value && typeof value === 'object') {
    for (const v of Object.values(value)) nodeIds(v, out)
  }
  return out
}

export function noteTurnCommand(chat: string, at: number, args: unknown, result: unknown) {
  if (!chat) return
  const nodes = touched.get(chat) ?? new Map<string, number>()
  for (const id of nodeIds([args, result])) if (!nodes.has(id)) nodes.set(id, at)
  touched.set(chat, nodes)
}

/** Cancels the jobs that a stopped turn started: on nodes its commands touched, started since then. Returns the cancelled node ids. */
export function cancelTurnJobs(chat: string): string[] {
  const nodes = touched.get(chat)
  touched.delete(chat)
  if (!nodes) return []
  const stopped = [...nodes].filter(([id, at]) => {
    const job = nodeById(id)?.data.job
    return !!job && job.started >= at
  }).map(([id]) => id)
  for (const id of stopped) void cancel(id)
  return stopped
}

/** A turn that ended normally leaves its jobs running; forget what it touched. */
export const forgetTurn = (chat: string) => touched.delete(chat)
