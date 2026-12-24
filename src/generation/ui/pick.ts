import { create } from 'zustand'

import { BASE, sizeFor } from '../../canvas/layout'
import type { SubjectLink } from '../../library/library'
import { freeSpot, GAP } from '../../canvas/placement'
import { currentOutput, edgeId, nodeById, useReel, type NodePatch, type ReelNode } from '../../canvas/store'
import type { MediaKind } from '../../ui/files'
import { admitRef, type RefKind } from '../refs'
import { fileKey } from '../../platform/gateway/api'

export const usePick = create<{ target: string | null }>(() => ({ target: null }))

let unsubscribe: (() => void) | null = null

const pickable = (n: ReelNode) => (n.type === 'text' ? !!n.data.text.trim() : (n.type === 'image' || n.type === 'video' || n.type === 'audio') && !!currentOutput(n))

export function selectOnly(id: string) {
  const { nodes, edges, setGraph } = useReel.getState()
  setGraph(nodes.map((n) => (n.selected === (n.id === id) ? n : { ...n, selected: n.id === id })), edges)
}

export function toggleRef(target: string, source: string) {
  const { nodes, edges, onEdgesChange, link } = useReel.getState()
  const id = edgeId(source, target)
  const kind = nodes.find((n) => n.id === source)?.type
  if (edges.some((e) => e.id === id)) onEdgesChange([{ type: 'remove', id }])
  else if (kind === 'text' || admitRef(nodes.find((n) => n.id === target)!, kind as RefKind)) link(source, target)
}

function toggleGroup(target: string, group: string) {
  const { nodes, edges, onEdgesChange, link } = useReel.getState()
  const members = nodes.filter((n) => n.parentId === group && n.type !== 'text' && pickable(n))
  const linked = members.filter((n) => edges.some((e) => e.id === edgeId(n.id, target)))
  if (members.length && linked.length === members.length) return onEdgesChange(linked.map((n) => ({ type: 'remove', id: edgeId(n.id, target) })))
  for (const n of members) if (!linked.includes(n) && admitRef(nodeById(target)!, n.type as RefKind)) link(n.id, target)
}

export function stopPick() {
  unsubscribe?.()
  unsubscribe = null
  usePick.setState({ target: null })
}

export function startPick(target: string) {
  stopPick()
  usePick.setState({ target })
  unsubscribe = useReel.subscribe((s) => {
    if (!s.nodes.some((n) => n.id === target)) return stopPick()
    const selected = s.nodes.filter((n) => n.selected)
    if (selected.length === 1 && selected[0].id === target) return
    const picked = selected.length === 1 ? selected[0] : null
    selectOnly(target)
    if (picked?.type === 'group') toggleGroup(target, picked.id)
    else if (picked && pickable(picked)) toggleRef(target, picked.id)
  })
}

const SHOWS = (n: ReelNode, src: string) => {
  const out = n.type !== 'group' && currentOutput(n)
  return !!out && fileKey(out) === fileKey(src)
}

/** Uses a picked file as a reference: the node on the canvas that already shows it, else a new node in a free spot left of the target. */
export function addRef(target: ReelNode, src: string, kind: MediaKind, name: string, subject?: SubjectLink, data?: NodePatch): string | undefined {
  const { nodes, edges, addNode, link } = useReel.getState()
  const linked = (n: ReelNode) => edges.some((e) => e.id === edgeId(n.id, target.id))
  const shows = nodes.filter((n) => n.id !== target.id && SHOWS(n, src))
  const shown = shows.find(linked) ?? shows[0]
  if (shown) {
    const ok = linked(shown) || admitRef(target, kind)
    if (!linked(shown) && ok) link(shown.id, target.id)
    selectOnly(target.id)
    return ok ? shown.id : undefined
  }
  if (!admitRef(target, kind)) return
  const [w, h] = kind === 'video' ? sizeFor(16 / 9) : [BASE, BASE]
  const id = addNode(kind, freeSpot({ x: target.position.x - w - GAP, y: target.position.y }, w, h), { ...(data ?? { outputs: [src] }), name, subject })
  link(id, target.id)
  selectOnly(target.id)
  return id
}
