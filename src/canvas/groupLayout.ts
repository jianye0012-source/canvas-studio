import type { XYPosition } from '@xyflow/react'

import { fitGroup, size } from './commands'
import { useReel, type ReelNode } from './store'

export type Arrange = 'grid' | 'horizontal' | 'vertical'

export const ARRANGES: Arrange[] = ['grid', 'horizontal', 'vertical']

const GAP = 36

function arrangeNodes(list: ReelNode[], mode: Arrange) {
  const { nodes, edges, setGraph } = useReel.getState()
  const kids = [...list].sort((a, b) => (Math.abs(a.position.y - b.position.y) > 8 ? a.position.y - b.position.y : a.position.x - b.position.x))
  if (!kids.length) return
  const sizes = kids.map(size)
  const cols = mode === 'grid' ? Math.ceil(Math.sqrt(kids.length)) : mode === 'horizontal' ? kids.length : 1
  const cw = Math.max(...sizes.map(([w]) => w))
  const ch = Math.max(...sizes.map(([, h]) => h))
  const at = new Map<string, XYPosition>()
  const left = Math.min(...kids.map((n) => n.position.x))
  const top = Math.min(...kids.map((n) => n.position.y))
  let [x, y] = [left, top]
  kids.forEach((n, i) => {
    if (mode === 'grid') at.set(n.id, { x: left + (i % cols) * (cw + GAP), y: top + Math.floor(i / cols) * (ch + GAP) })
    else at.set(n.id, { x, y })
    x += mode === 'horizontal' ? sizes[i][0] + GAP : 0
    y += mode === 'vertical' ? sizes[i][1] + GAP : 0
  })
  setGraph(nodes.map((n) => (at.has(n.id) ? { ...n, position: at.get(n.id)! } : n)), edges)
}

export function arrangeGroup(id: string, mode: Arrange) {
  arrangeNodes(useReel.getState().nodes.filter((n) => n.parentId === id), mode)
  fitGroup(id)
}

export function arrangeSelection(mode: Arrange) {
  const picked = useReel.getState().nodes.filter((n) => n.selected)
  const parent = picked[0]?.parentId
  const shared = picked.every((n) => n.parentId === parent)
  arrangeNodes(shared ? picked : picked.filter((n) => !n.parentId), mode)
  if (shared && parent) fitGroup(parent)
}
