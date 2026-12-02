import type { XYPosition } from '@xyflow/react'

import { BASE, nodeSize, sizeFor } from './layout'
import { useReel, type ReelNode } from './store'

export const GAP = 120
export const ROW = 60

const SIDE = 40

/** A node's box on the canvas; one that has not been drawn yet takes its set size, or the size its aspect gives it. */
function boxOf(n: ReelNode, nodes: ReelNode[]) {
  const [w, h] = n.measured?.width && n.measured.height ? [n.measured.width, n.measured.height]
    : n.style?.width && n.style.height ? [Number(n.style.width), Number(n.style.height)] : nodeSize(n, n.data.aspect ?? null)
  const parent = n.parentId ? nodes.find((p) => p.id === n.parentId) : undefined
  return { x: n.position.x + (parent?.position.x ?? 0), y: n.position.y + (parent?.position.y ?? 0), w, h }
}

/** The spot at `at`, moved down until a `w`×`h` node there keeps clear of every node on the canvas (`skip` and the nodes inside it left out). */
export function freeSpot(at: XYPosition, w: number, h: number, skip?: string): XYPosition {
  const { nodes } = useReel.getState()
  const boxes = nodes.filter((n) => !n.hidden && !(skip && (n.id === skip || n.parentId === skip))).map((n) => boxOf(n, nodes))
  let { x, y } = at
  for (let i = 0; i < 200; i++) {
    const hit = boxes.find((b) => x < b.x + b.w + SIDE && x + w + SIDE > b.x && y < b.y + b.h + ROW && y + h + ROW > b.y)
    if (!hit) break
    y = hit.y + hit.h + ROW
  }
  return { x, y }
}

/** Moves a node just put on the canvas (a group with its members) to the nearest free spot below where it is. */
export function settle(id: string) {
  const { nodes, edges, setGraph } = useReel.getState()
  const node = nodes.find((n) => n.id === id)
  if (!node) return
  const b = boxOf(node, nodes)
  const to = freeSpot({ x: b.x, y: b.y }, b.w, b.h, id)
  if (to.y !== b.y) setGraph(nodes.map((n) => (n.id === id ? { ...n, position: { x: n.position.x, y: n.position.y + to.y - b.y } } : n)), edges)
}

const CELL_GAP = 40

/** Spots for `n` new nodes in a grid from `at`, each cell big enough for any default node; `cell` is its size. */
export function gridSpots(at: XYPosition, n: number): XYPosition[] & { cell: [number, number] } {
  const cols = Math.ceil(Math.sqrt(n))
  const [w, h] = [sizeFor(16 / 9)[0], BASE]
  const spots = Array.from({ length: n }, (_, i) => ({ x: at.x + (i % cols) * (w + CELL_GAP), y: at.y + Math.floor(i / cols) * (h + ROW) }))
  return Object.assign(spots, { cell: [w, h] as [number, number] })
}

export function rightOf(source: ReelNode, w = BASE, h = BASE): XYPosition {
  const b = boxOf(source, useReel.getState().nodes)
  return freeSpot({ x: b.x + b.w + GAP, y: b.y }, w, h)
}

type Box = { x: number; y: number; w: number; h: number }

const obstacles = (skip?: string) => {
  const { nodes } = useReel.getState()
  return nodes.filter((n) => !n.hidden && !(skip && (n.id === skip || n.parentId === skip))).map((n) => boxOf(n, nodes))
}

const clear = (boxes: Box[], x: number, y: number, w: number, h: number) =>
  !boxes.some((b) => x < b.x + b.w + SIDE && x + w + SIDE > b.x && y < b.y + b.h + ROW && y + h + ROW > b.y)

/** Vertical moves count double, so a node nudged off a row stays in that row. */
const nudge = (a: XYPosition, b: XYPosition) => Math.hypot(a.x - b.x, 2 * (a.y - b.y))

/** The free spot nearest `at` for a `w`×`h` node, in any direction: `at` itself when nothing is in the way. */
export function freeNear(at: XYPosition, w: number, h: number, skip?: string): XYPosition {
  const boxes = obstacles(skip)
  if (clear(boxes, at.x, at.y, w, h)) return at
  const xs = [at.x, ...boxes.flatMap((b) => [b.x + b.w + SIDE, b.x - w - SIDE])]
  const ys = [at.y, ...boxes.flatMap((b) => [b.y + b.h + ROW, b.y - h - ROW])]
  let best: XYPosition | null = null
  for (const x of xs) for (const y of ys) {
    const spot = { x, y }
    if ((!best || nudge(spot, at) < nudge(best, at)) && clear(boxes, x, y, w, h)) best = spot
  }
  return best ?? freeSpot(at, w, h, skip)
}

/** The size a node of `kind` with `data` takes once it is drawn. */
export function sizeOfNew(node: Pick<ReelNode, 'type' | 'data'>): [number, number] {
  return nodeSize(node as ReelNode, node.data.aspect ?? null)
}

/**
 * Where a `w`×`h` node made from `source` goes: under the last node already made from it (a tidy column), else to its right, or
 * under it when the source sits in a row of neighbours (so a row of sources gets a row of results); the nearest free spot when
 * those are taken.
 */
export function besideSource(source: ReelNode, w: number, h: number, skip?: string): XYPosition {
  const { nodes, edges } = useReel.getState()
  const boxes = obstacles(skip)
  const b = boxOf(source, nodes)
  const kids = edges.filter((e) => e.source === source.id && e.target !== skip).map((e) => nodes.find((n) => n.id === e.target))
    .filter((n): n is ReelNode => !!n && !n.hidden).map((n) => boxOf(n, nodes))
  const top = nodes.filter((n) => n.id !== source.id && n.id !== skip && n.type !== 'group' && !n.hidden && n.parentId === source.parentId).map((n) => boxOf(n, nodes))
  const inRow = top.some((o) => o.y < b.y + b.h && o.y + o.h > b.y && Math.min(Math.abs(o.x - b.x - b.w), Math.abs(b.x - o.x - o.w)) <= 2 * GAP)
  const inColumn = top.some((o) => o.x < b.x + b.w && o.x + o.w > b.x && Math.min(Math.abs(o.y - b.y - b.h), Math.abs(b.y - o.y - o.h)) <= 2 * ROW + GAP)
  const right = { x: b.x + b.w + GAP, y: b.y }
  const below = { x: b.x, y: b.y + b.h + ROW }
  const last = kids.sort((p, q) => p.y + p.h - q.y - q.h).pop()
  const tries = [...(last ? [{ x: last.x, y: last.y + last.h + ROW }] : []), ...(inRow && !inColumn ? [below, right] : [right, below])]
  return tries.find((p) => clear(boxes, p.x, p.y, w, h)) ?? freeNear(tries[0], w, h, skip)
}

/** Adds an image node for `image` at the free spot nearest `at`, so pictures dropped one after another don't pile up. */
export function dropImage(at: XYPosition, image: string, name: string): string {
  const id = useReel.getState().addNode('image', at, { outputs: [image], name })
  placeNode(id, { at })
  return id
}

/** Moves top-level node `id` to a free spot: beside `near`, or nearest `at`; returns where it went. */
export function placeNode(id: string, how: { near?: ReelNode | null; at?: XYPosition }): XYPosition {
  const { nodes, edges, setGraph } = useReel.getState()
  const node = nodes.find((n) => n.id === id)
  if (!node) return how.at ?? { x: 0, y: 0 }
  const [w, h] = sizeOfNew(node)
  const to = how.near ? besideSource(how.near, w, h, id) : freeNear(how.at ?? node.position, w, h, id)
  const position = { x: Math.round(to.x), y: Math.round(to.y) }
  setGraph(nodes.map((n) => (n.id === id ? { ...n, position } : n)), edges)
  return position
}
