import type { Edge } from '@xyflow/react'

import { useReel, withData, type ReelNode } from './store'

const LIMIT = 100
const SETTLE_MS = 400
const LIVE = ['job', 'outputs', 'current', 'error', 'errorDetail', 'retryOn', 'failedJob', 'genKey'] as const

interface Snapshot { nodes: ReelNode[]; edges: Edge[]; running: Set<string>; key: string }

let past: Snapshot[] = []
let future: Snapshot[] = []
let current: Snapshot | null = null
let timer = 0
let applying = false
let arrived = new Set<string>()
/** the live arrays the last snapshot was taken from: a write that only touched progress or selection changes neither */
let snapped: { nodes: ReelNode[] | null; edges: Edge[] | null } = { nodes: null, edges: null }

const edits = (d: ReelNode['data']) => Object.fromEntries(Object.entries(d).filter(([k]) => !(LIVE as readonly string[]).includes(k)))

const live = (d: ReelNode['data']) => Object.fromEntries(LIVE.map((k) => [k, d[k]]))

const shown = (n: ReelNode): string | undefined => n.data.outputs[n.data.current]

function keyOf(nodes: ReelNode[], edges: Edge[], pick: (n: ReelNode) => string | undefined = shown) {
  return JSON.stringify([nodes.map((n) => ({ ...n, data: { ...edits(n.data), shown: pick(n) } })), edges])
}

function capture(): Snapshot {
  const { nodes, edges } = useReel.getState()
  const running = new Set(nodes.filter((n) => n.data.job).map((n) => n.id))
  const clean = nodes.map(({ selected: _, dragging: __, measured: ___, ...n }) => ({ ...n, data: { ...n.data, job: null } }) as ReelNode)
  const cleanEdges = edges.map(({ selected: _, ...e }) => e as Edge)
  return { nodes: clean, edges: cleanEdges, running, key: keyOf(clean, cleanEdges) }
}

function generatedOnly(next: Snapshot, prev: Snapshot) {
  const before = new Map(prev.nodes.map((n) => [n.id, n]))
  const fresh = (n: ReelNode) => {
    const was = before.get(n.id)
    const pick = shown(n)
    return !!was && !!pick && prev.running.has(n.id) && !was.data.outputs.includes(pick)
  }
  return keyOf(next.nodes, next.edges, (n) => (fresh(n) ? shown(before.get(n.id)!) : shown(n))) === prev.key
}

function noteArrivals(next: Snapshot, prev: Snapshot) {
  const before = new Map(prev.nodes.map((n) => [n.id, n.data.outputs]))
  for (const n of next.nodes) {
    const was = before.get(n.id)
    if (was && prev.running.has(n.id)) n.data.outputs.filter((src) => !was.includes(src)).forEach((src) => arrived.add(src))
  }
}

function settle() {
  const live = useReel.getState()
  if (current && live.nodes === snapped.nodes && live.edges === snapped.edges) return
  const next = capture()
  if (current) noteArrivals(next, current)
  if (current && next.key !== current.key && !generatedOnly(next, current)) {
    past.push(current)
    if (past.length > LIMIT) past.shift()
    future = []
  }
  current = next
  snapped = { nodes: live.nodes, edges: live.edges }
}

export function startHistory() {
  past = []
  future = []
  arrived = new Set()
  current = capture()
  snapped = { nodes: useReel.getState().nodes, edges: useReel.getState().edges }
  return useReel.subscribe(() => {
    if (applying) return
    clearTimeout(timer)
    timer = window.setTimeout(settle, SETTLE_MS)
  })
}

function restore(n: ReelNode, was: ReelNode): ReelNode {
  const data = { ...n.data, ...live(was.data) }
  const pick = shown(was) ?? ''
  const newer = arrived.has(pick) && !n.data.outputs.includes(pick)
  const at = was.data.outputs.indexOf(shown(n) ?? '')
  return withData({ ...n, measured: was.measured }, at >= 0 && !newer ? { ...data, current: at } : data)
}

function apply(snap: Snapshot) {
  const { nodes, setGraph } = useReel.getState()
  const now = new Map(nodes.map((n) => [n.id, n]))
  applying = true
  setGraph(snap.nodes.map((n) => {
    const was = now.get(n.id)
    return was ? restore(n, was) : n
  }), snap.edges)
  applying = false
  current = capture()
  snapped = { nodes: useReel.getState().nodes, edges: useReel.getState().edges }
}

export const canUndo = () => past.length > 0 || (!!current && capture().key !== current.key)

export const canRedo = () => future.length > 0

export function undo() {
  clearTimeout(timer)
  settle()
  const prev = past.pop()
  if (!prev || !current) return
  future.push(current)
  apply(prev)
}

export function redo() {
  const next = future.pop()
  if (!next || !current) return
  past.push(current)
  apply(next)
}
