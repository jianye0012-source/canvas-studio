/** What one save changed in a canvas: only the nodes and edges that are new or edited, plus what was removed. */
export interface ProjectChanges {
  /** the revision the save starts from; the row must still be at it */
  base: number
  name?: string
  viewport?: unknown
  nodes?: Record<string, any>[]
  removed?: string[]
  /** the full node order, sent only when it differs from the saved one */
  order?: string[]
  edges?: Record<string, any>[]
  edgesRemoved?: string[]
  edgeOrder?: string[]
}

const list = (value: unknown): any[] => (Array.isArray(value) ? value : [])
const ids = (nodes: any[]) => nodes.filter((n) => n && typeof n.id === 'string').map((n) => String(n.id))

/**
 * Applies a canvas patch to the saved project. The client sends a whole node, never a field patch,
 * so a node changed by two tabs is last-writer-wins per node while the rest of the canvas is untouched.
 */
export function applyProjectChanges(project: Record<string, any>, changes: ProjectChanges): Record<string, any> {
  const nodes = new Map<string, any>()
  for (const n of list(project.nodes)) if (n && typeof n.id === 'string') nodes.set(n.id, n)
  for (const n of list(changes.nodes)) if (n && typeof n.id === 'string') nodes.set(n.id, n)
  for (const id of list(changes.removed)) nodes.delete(String(id))
  const order = list(changes.order).length ? list(changes.order).map(String) : [...nodes.keys()]
  const known = new Set(order)
  const orderedNodes = [...order.filter((id) => nodes.has(id)).map((id) => nodes.get(id)), ...[...nodes.values()].filter((n) => !known.has(n.id))]

  const edges = new Map<string, any>()
  for (const e of list(project.edges)) if (e && typeof e.id === 'string') edges.set(e.id, e)
  for (const e of list(changes.edges)) if (e && typeof e.id === 'string') edges.set(e.id, e)
  for (const id of list(changes.edgesRemoved)) edges.delete(String(id))
  const edgeOrder = list(changes.edgeOrder).length ? list(changes.edgeOrder).map(String) : [...edges.keys()]
  const knownEdges = new Set(edgeOrder)
  const orderedEdges = [...edgeOrder.filter((id) => edges.has(id)).map((id) => edges.get(id)), ...[...edges.values()].filter((e) => !knownEdges.has(e.id))]

  return {
    ...project,
    ...(changes.name !== undefined ? { name: String(changes.name) } : {}),
    ...(changes.viewport !== undefined ? { viewport: changes.viewport } : {}),
    nodes: orderedNodes,
    edges: orderedEdges,
  }
}

/** Node ids a patch touches, for the server's own checks and tests. */
export const touchedNodes = (changes: ProjectChanges) => [...ids(list(changes.nodes)), ...list(changes.removed).map(String)]
