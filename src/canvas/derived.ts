import type { Edge } from '@xyflow/react'

import type { ReelNode } from './store'

function memo<T extends object, R>(build: (list: T) => R) {
  const cache = new WeakMap<T, R>()
  return (list: T): R => {
    let hit = cache.get(list)
    if (hit === undefined) {
      hit = build(list)
      cache.set(list, hit)
    }
    return hit
  }
}

const NONE: ReelNode[] = []

export const selectedCount = memo((nodes: ReelNode[]) => nodes.reduce((a, n) => a + (n.selected ? 1 : 0), 0))

const childrenByParent = memo((nodes: ReelNode[]) => {
  const map = new Map<string, ReelNode[]>()
  for (const n of nodes) {
    if (!n.parentId) continue
    const list = map.get(n.parentId)
    if (list) list.push(n)
    else map.set(n.parentId, [n])
  }
  return map
})

export const childrenOf = (nodes: ReelNode[], id: string) => childrenByParent(nodes).get(id) ?? NONE

const byScript = memo((nodes: ReelNode[]) => {
  const map = new Map<string, ReelNode[]>()
  for (const n of nodes) {
    const ref = n.data.scriptRef
    if (!ref) continue
    const at = ref.indexOf(':')
    const key = at < 0 ? ref : ref.slice(0, at)
    const list = map.get(key)
    if (list) list.push(n)
    else map.set(key, [n])
  }
  return map
})

export const scriptMembers = (nodes: ReelNode[], scriptId: string) => byScript(nodes).get(scriptId) ?? NONE

export const edgeTargets = memo((edges: Edge[]) => new Set(edges.map((e) => e.target)))

export const nodeIndex = memo((nodes: ReelNode[]) => new Map(nodes.map((n) => [n.id, n])))

export const selectedIds = memo((nodes: ReelNode[]) => nodes.filter((n) => n.selected).map((n) => n.id))

let sigNodes: ReelNode[] | null = null
let sigEdges: Edge[] | null = null
let sig = ''

/**
 * What prompt editing reads from the graph: node names, kinds and results, and how nodes are wired.
 * A subscription on this string ignores selection, dragging and progress, which change the arrays every frame.
 */
export function promptSignature(nodes: ReelNode[], edges: Edge[]) {
  if (nodes === sigNodes && edges === sigEdges) return sig
  sig = nodes.map((n) => `${n.id}\u0001${n.type}\u0001${n.data.name}\u0001${n.data.outputs.join('\u0002')}\u0001${n.data.current}`).join('\u0003')
    + `\u0004${edges.map((e) => `${e.source}>${e.target}`).join(',')}`
  sigNodes = nodes
  sigEdges = edges
  return sig
}
