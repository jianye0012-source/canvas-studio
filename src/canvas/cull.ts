export interface Box { x: number; y: number; w: number; h: number }

export interface CullItem { id: string; box: Box | null; keep?: boolean }

export interface CullEdge { id: string; source: string; target: string }

const CULL_MARGIN = 0.25

export function viewBox([tx, ty, zoom]: readonly [number, number, number], width: number, height: number, margin = CULL_MARGIN): Box {
  const w = width / zoom
  const h = height / zoom
  return { x: (0 - tx) / zoom - w * margin, y: (0 - ty) / zoom - h * margin, w: w * (1 + 2 * margin), h: h * (1 + 2 * margin) }
}

export const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

export function cullNodes(items: Iterable<CullItem>, view: Box): Set<string> {
  const out = new Set<string>()
  for (const { id, box, keep } of items) if (!keep && box && box.w > 0 && box.h > 0 && !overlaps(box, view)) out.add(id)
  return out
}

export function cullEdges(edges: Iterable<CullEdge>, boxes: ReadonlyMap<string, Box>, view: Box): Set<string> {
  const out = new Set<string>()
  for (const e of edges) {
    const a = boxes.get(e.source)
    const b = boxes.get(e.target)
    if (!a || !b) continue
    const x = Math.min(a.x, b.x)
    const y = Math.min(a.y, b.y)
    const span = { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }
    if (!overlaps(span, view)) out.add(e.id)
  }
  return out
}

export function flips(before: ReadonlySet<string>, after: ReadonlySet<string>): { hide: string[]; show: string[] } {
  const hide: string[] = []
  const show: string[] = []
  for (const id of after) if (!before.has(id)) hide.push(id)
  for (const id of before) if (!after.has(id)) show.push(id)
  return { hide, show }
}

const FAR_ENTER = 0.35
const FAR_EXIT = 0.43
const FAR_MIN_NODES = 30

export function cameraLod(zoom: number, nodes: number, far: boolean): boolean {
  if (nodes < FAR_MIN_NODES) return false
  return far ? zoom < FAR_EXIT : zoom <= FAR_ENTER
}
const PLACEHOLDER_ENTER = 0.2
const PLACEHOLDER_EXIT = 0.24
const PLACEHOLDER_MIN_NODES = 60

export function placeholderLod(zoom: number, nodes: number, on: boolean): boolean {
  if (nodes < PLACEHOLDER_MIN_NODES) return false
  return on ? zoom < PLACEHOLDER_EXIT : zoom <= PLACEHOLDER_ENTER
}
