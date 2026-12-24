import type { XYPosition } from '@xyflow/react'

import { admitLink } from '../generation/refs'
import type { Kind } from '../generation/models'
import { download } from '../platform/download'
import { absolute, size } from './commands'
import { BASE } from './layout'
import { freeSpot } from './placement'
import { currentOutput, useReel, type ReelNode } from './store'

const GAP = 160
const STAGGER = 300

export const loose = (nodes: ReelNode[]) => nodes.filter((n) => n.type !== 'group')

export const downloadable = (nodes: ReelNode[]) => loose(nodes).flatMap((n) => (n.type === 'text' || n.type === 'script' ? [] : currentOutput(n) ?? []))

export function downloadAll(nodes: ReelNode[]) {
  downloadable(nodes).forEach((src, i) => setTimeout(() => download(src), i * STAGGER))
}

export function generateFrom(kind: Kind, nodes: ReelNode[], at?: XYPosition): string {
  const { nodes: all } = useReel.getState()
  const list = loose(nodes)
  const boxes = list.map((n) => { const p = absolute(n, all); const [w, h] = size(n); return { ...p, w, h } })
  const x = Math.max(...boxes.map((b) => b.x + b.w)) + GAP
  const y = Math.min(...boxes.map((b) => b.y))
  const id = useReel.getState().addNode(kind, at ?? freeSpot({ x, y }, BASE, BASE))
  for (const n of [...list].sort((a, b) => absolute(a, all).y - absolute(b, all).y)) if (admitLink(n.id, id)) useReel.getState().link(n.id, id)
  return id
}
