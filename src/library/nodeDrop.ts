import type { Node, XYPosition } from '@xyflow/react'
import { create } from 'zustand'

import { nodeById, useReel, type ReelNode } from '../canvas/store'
import { t } from '../platform/i18n'
import { addAssets, canSaveAsset, draftOf } from './assets'
import { toast } from '../ui/Toast'

export const useNodeDrop = create<{ hover: string | null }>(() => ({ hover: null }))

let start: Map<string, XYPosition> | null = null

function under(x: number, y: number) {
  const hits = document.elementsFromPoint(x, y)
  if (!hits.some((el) => el.closest('[data-asset-panel]'))) return { over: false, folder: null }
  const row = hits.map((el) => el.closest<HTMLElement>('[data-asset-folder]')).find((el) => !!el)
  return { over: true, folder: row?.dataset.assetFolder ?? null }
}

export function nodeDragStart(nodes: Node[]) {
  start = new Map(nodes.map((n) => [n.id, { ...n.position }]))
}

export function nodeDrag(e: MouseEvent | TouchEvent) {
  if (!start || !('clientX' in e)) return
  const { folder } = under(e.clientX, e.clientY)
  if (useNodeDrop.getState().hover !== folder) useNodeDrop.setState({ hover: folder })
}

async function saveNodesTo(ids: string[], folder: string) {
  const nodes = ids.map(nodeById).filter((n): n is ReelNode => !!n && canSaveAsset(n))
  if (!nodes.length) return toast(t('massets.noCanvasContent'), true)
  await addAssets(nodes.map((n) => {
    const d = draftOf(n)
    return { name: d.name, type: n.type === 'audio' ? 'audio' as const : 'other' as const, cover: d.cover, folder, items: [d.item] }
  }))
  toast(t('massets.created'))
}

export function nodeDragStop(e: MouseEvent | TouchEvent): boolean {
  const moved = start
  start = null
  useNodeDrop.setState({ hover: null })
  const p = 'clientX' in e ? e : e.changedTouches[0]
  if (!moved || !p) return false
  const { over, folder } = under(p.clientX, p.clientY)
  if (!over) return false
  const { nodes, edges, setGraph } = useReel.getState()
  setGraph(nodes.map((n) => (moved.has(n.id) ? { ...n, position: moved.get(n.id)! } : n)), edges)
  if (folder) void saveNodesTo([...moved.keys()], folder)
  return true
}
