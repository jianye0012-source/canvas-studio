import type { Edge } from '@xyflow/react'

import { inputKey } from '../generation/generate'
import type { ReelNode } from './store'

let nodes: ReelNode[] = []
let edges: Edge[] = []
let stale = new Set<string>()
let dataOf = new Map<string, ReelNode['data']>()

/**
 * Nodes whose saved inputs no longer match what they would send. Computed once for the whole graph:
 * asking per node would fingerprint every node again on each unrelated change, which is the bulk of a drag frame.
 */
const sameData = (list: ReelNode[]) => {
  if (list.length !== dataOf.size) return false
  for (const n of list) if (dataOf.get(n.id) !== n.data) return false
  return true
}

export function staleIds(list: ReelNode[], links: Edge[]): Set<string> {
  if (list === nodes && links === edges) return stale
  // dragging replaces the node objects but keeps their data: the inputs cannot have changed
  if (links === edges && sameData(list)) {
    nodes = list
    return stale
  }
  const next = new Set<string>()
  for (const n of list) {
    const { genKey, job, outputs } = n.data
    if (!genKey || job || !outputs.length) continue
    if (inputKey(n) !== genKey) next.add(n.id)
  }
  nodes = list
  edges = links
  stale = next
  dataOf = new Map(list.map((n) => [n.id, n.data]))
  return next
}
