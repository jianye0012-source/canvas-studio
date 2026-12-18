import { create } from 'zustand'

import { absolute, size } from './commands'
import type { ReelNode } from './store'

export const useOutlierCheck = create<{ round: number }>(() => ({ round: 0 }))

export function outliers(nodes: ReelNode[], minZoom: number): ReelNode[] {
  const top = nodes.filter((n) => !n.parentId)
  if (top.length <= 1) return []
  const boxes = top.map((n) => { const p = absolute(n, nodes); const [w, h] = size(n); return { n, x: p.x, y: p.y, w, h, cx: p.x + w / 2, cy: p.y + h / 2 } })
  const width = Math.max(...boxes.map((b) => b.x + b.w)) - Math.min(...boxes.map((b) => b.x))
  const height = Math.max(...boxes.map((b) => b.y + b.h)) - Math.min(...boxes.map((b) => b.y))
  if (Math.min(innerWidth / (2 * width), innerHeight / (2 * height)) >= minZoom) return []
  const reach = 0.8 * Math.max(innerWidth / minZoom, innerHeight / minZoom)
  const root = boxes.map((_, i) => i)
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])))
  boxes.forEach((a, i) => boxes.forEach((b, j) => {
    if (j > i && Math.abs(a.cx - b.cx) < reach && Math.abs(a.cy - b.cy) < reach) root[find(i)] = find(j)
  }))
  const sizes = new Map<number, number>()
  boxes.forEach((_, i) => sizes.set(find(i), (sizes.get(find(i)) ?? 0) + 1))
  if (sizes.size <= 1) return []
  const main = [...sizes].sort((a, b) => b[1] - a[1])[0][0]
  return boxes.filter((_, i) => find(i) !== main).map((b) => b.n)
}
