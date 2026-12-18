import type { Edge, FitViewOptions, XYPosition } from '@xyflow/react'
import type { ELK } from 'elkjs/lib/elk-api'
import { create } from 'zustand'

import { outliers, useOutlierCheck } from './clusters'
import { size } from './commands'
import { MIN_ZOOM } from './layout'
import { useReel, type ReelNode } from './store'

const NODE_GAP = 100
const BLOCK_GAP = NODE_GAP * 1.5
const ROW_WIDTH = 3200
const GRID = 12

type Link = [string, string]

interface Block { pos: Map<string, XYPosition>; w: number; h: number }

export const useTidy = create<{ before: Map<string, XYPosition> | null }>(() => ({ before: null }))

function linksOf(nodes: ReelNode[], edges: Edge[]): Link[] {
  const owner = (id: string) => nodes.find((n) => n.id === id)?.parentId ?? id
  return edges.map((e): Link => [owner(e.source), owner(e.target)]).filter(([a, b]) => a !== b)
}

const corner = (list: ReelNode[]) => ({ x: Math.min(...list.map((n) => n.position.x)), y: Math.min(...list.map((n) => n.position.y)) })

const reading = (a: XYPosition, b: XYPosition) => (Math.abs(a.y - b.y) > 1 ? a.y - b.y : a.x - b.x)

function workflows(top: ReelNode[], links: Link[]): ReelNode[][] {
  const root = new Map(top.map((n) => [n.id, n.id]))
  const find = (id: string): string => (root.get(id) === id ? id : find(root.get(id)!))
  for (const [a, b] of links) if (root.has(a) && root.has(b)) root.set(find(a), find(b))
  const groups = new Map<string, ReelNode[]>()
  for (const n of top) groups.set(find(n.id), [...(groups.get(find(n.id)) ?? []), n])
  return [...groups.values()].sort((a, b) => reading(corner(a), corner(b)))
}

let engine: Promise<ELK> | null = null

const elk = () => (engine ??= import('elkjs/lib/elk.bundled.js').then(({ default: Elk }) => new Elk()).catch((e: unknown) => {
  engine = null
  throw e
}))

const snap = (v: number) => Math.round(v / GRID) * GRID

async function layered(block: ReelNode[], links: Link[]): Promise<Block | null> {
  const ids = new Set(block.map((n) => n.id))
  const pairs = [...new Set(links.filter(([a, b]) => ids.has(a) && ids.has(b)).map(([a, b]) => `${a} ${b}`))].map((pair) => pair.split(' '))
  const sizes = new Map(block.map((n) => [n.id, size(n)]))
  const graph = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.spacing.nodeNode': String(NODE_GAP),
      'elk.layered.spacing.nodeNodeBetweenLayers': String(NODE_GAP * 2),
      'elk.padding': '[ top=0, left=0, bottom=0, right=0 ]',
    },
    children: [...block].sort((a, b) => reading(a.position, b.position)).map((n) => ({ id: n.id, width: Math.max(1, sizes.get(n.id)![0]), height: Math.max(1, sizes.get(n.id)![1]) })),
    edges: pairs.map(([a, b]) => ({ id: `e-${a}-${b}`, sources: [a], targets: [b] })),
  }
  const laid = await elk().then((e) => e.layout(graph)).catch(() => null)
  if (!laid?.children?.length) return null
  const left = Math.min(...laid.children.map((c) => c.x ?? 0))
  const top = Math.min(...laid.children.map((c) => c.y ?? 0))
  const pos = new Map(laid.children.map((c) => [c.id, { x: (c.x ?? 0) - left, y: (c.y ?? 0) - top }]))
  const w = Math.max(...[...pos].map(([id, at]) => at.x + sizes.get(id)![0]))
  const h = Math.max(...[...pos].map(([id, at]) => at.y + sizes.get(id)![1]))
  return { pos, w, h }
}

function apply(placed: Map<string, XYPosition>, remember: boolean): boolean {
  const { nodes, edges, setGraph } = useReel.getState()
  const moved = nodes.filter((n) => placed.has(n.id))
  if (moved.every((n) => Math.abs(n.position.x - placed.get(n.id)!.x) <= 0.5 && Math.abs(n.position.y - placed.get(n.id)!.y) <= 0.5)) return false
  if (remember) useTidy.setState({ before: new Map(moved.map((n) => [n.id, n.position])) })
  setGraph(nodes.map((n) => (placed.has(n.id) ? { ...n, position: placed.get(n.id)! } : n)), edges)
  return true
}

export async function tidy(): Promise<boolean> {
  const { nodes, edges } = useReel.getState()
  const top = nodes.filter((n) => !n.parentId)
  if (!top.length) return false
  const links = linksOf(nodes, edges)
  const origin = { x: snap(corner(top).x), y: snap(corner(top).y) }
  const placed = new Map<string, XYPosition>()
  let x = origin.x
  let y = origin.y
  let row = 0
  for (const block of workflows(top, links)) {
    const laid = await layered(block, links)
    if (!laid) continue
    if (x > origin.x && x + laid.w > origin.x + ROW_WIDTH) { y += row + BLOCK_GAP; x = origin.x; row = 0 }
    for (const [id, p] of laid.pos) placed.set(id, { x: snap(x + p.x), y: snap(y + p.y) })
    x += laid.w + BLOCK_GAP
    row = Math.max(row, laid.h)
  }
  return apply(placed, true)
}

export async function tidyWorkflow(id: string): Promise<{ ids: string[]; changed: boolean } | null> {
  const { nodes, edges } = useReel.getState()
  const own = nodes.find((n) => n.id === id)?.parentId ?? id
  const links = linksOf(nodes, edges)
  const block = workflows(nodes.filter((n) => !n.parentId), links).find((list) => list.some((n) => n.id === own))
  if (!block || block.length < 2) return null
  const laid = await layered(block, links)
  if (!laid) return null
  const origin = corner(block)
  const placed = new Map([...laid.pos].map(([k, p]) => [k, { x: snap(origin.x + p.x), y: snap(origin.y + p.y) }]))
  return { ids: block.map((n) => n.id), changed: apply(placed, false) }
}

export function revertTidy() {
  const { before } = useTidy.getState()
  const { nodes, edges, setGraph } = useReel.getState()
  if (before) setGraph(nodes.map((n) => (before.has(n.id) ? { ...n, position: before.get(n.id)! } : n)), edges)
  useTidy.setState({ before: null })
}

export function fitMain(fitView: (options: FitViewOptions) => unknown) {
  const { nodes } = useReel.getState()
  const far = new Set(outliers(nodes, MIN_ZOOM).map((n) => n.id))
  void fitView({ duration: 300, nodes: far.size ? nodes.filter((n) => !n.parentId && !far.has(n.id)).map((n) => ({ id: n.id })) : undefined })
  if (far.size) useOutlierCheck.setState((s) => ({ round: s.round + 1 }))
}

export async function tidyCanvas(fitView: (options: FitViewOptions) => unknown): Promise<boolean> {
  if (!(await tidy())) return false
  setTimeout(() => fitMain(fitView), 50)
  return true
}
