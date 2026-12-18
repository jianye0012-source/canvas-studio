import type { XYPosition } from '@xyflow/react'

import { admitLink } from '../generation/refs'
import type { Kind } from '../generation/models'
import { addSubjects, type Subject } from '../library/library'
import { download } from '../platform/download'
import { grabFrame } from '../tools/video/frames'
import { absolute, size } from './commands'
import { BASE } from './layout'
import { freeSpot } from './placement'
import { currentOutput, useReel, type ReelNode } from './store'

const GAP = 160
const STAGGER = 300

export const loose = (nodes: ReelNode[]) => nodes.filter((n) => n.type !== 'group')

export const savable = (nodes: ReelNode[]) => loose(nodes).filter((n) => (n.type === 'image' || n.type === 'video') && !!currentOutput(n))

export const downloadable = (nodes: ReelNode[]) => loose(nodes).flatMap((n) => (n.type === 'text' || n.type === 'script' ? [] : currentOutput(n) ?? []))

export async function saveToLibrary(nodes: ReelNode[]): Promise<number> {
  const parts = await Promise.all(savable(nodes).map(async (n): Promise<Omit<Subject, 'id' | 'created'>> => {
    const src = currentOutput(n)!
    const base = { name: n.data.name, kind: 'none' as const, description: n.data.prompt }
    return n.type === 'video' ? { ...base, image: (await grabFrame(src, 'first', 0)).url, video: src } : { ...base, image: src }
  }))
  if (parts.length) await addSubjects(parts)
  return parts.length
}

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
