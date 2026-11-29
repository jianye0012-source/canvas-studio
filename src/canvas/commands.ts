import type { Edge, XYPosition } from '@xyflow/react'
import { create } from 'zustand'

import { t } from '../platform/i18n'
import { nodeSize } from './layout'
import { edgeId, newNodeId, useReel, withData, type ReelNode } from './store'
import { admitLink } from '../generation/refs'
import { defaultSettings } from '../generation/settings'

const NODE_GAP = 100
const GROUP_PAD = 40
const GROUP_TOP = 80
const COL_GAP = 160
const ROW_GAP = 80

export const size = (n: ReelNode): [number, number] => {
  if (n.measured?.width && n.measured.height) return [n.measured.width, n.measured.height]
  return n.style?.width ? [Number(n.style.width), Number(n.style.height)] : nodeSize(n, n.data.aspect ?? null)
}

export function absolute(n: ReelNode, nodes = useReel.getState().nodes): XYPosition {
  const parent = n.parentId ? nodes.find((p) => p.id === n.parentId) : null
  return parent ? { x: parent.position.x + n.position.x, y: parent.position.y + n.position.y } : n.position
}

const selectedNodes = () => useReel.getState().nodes.filter((n) => n.selected)

const withSuffix = (name: string) => {
  const suffix = t('node.copySuffix')
  return !name || name.endsWith(suffix) ? name : `${name} ${suffix}`
}

function cloneNodes(sources: ReelNode[], offset: XYPosition) {
  const { nodes } = useReel.getState()
  const ids = new Map(sources.map((n) => [n.id, newNodeId(n.type!)]))
  const copies = sources.map((n) => {
    const parentCopied = n.parentId && ids.has(n.parentId)
    const pos = parentCopied ? n.position : absolute(n, nodes)
    const copy = {
      ...n,
      id: ids.get(n.id)!,
      parentId: parentCopied ? ids.get(n.parentId!) : undefined,
      position: parentCopied ? pos : { x: pos.x + offset.x, y: pos.y + offset.y },
      selected: true,
      measured: undefined,
    }
    return withData(copy, { name: parentCopied ? n.data.name : withSuffix(n.data.name), job: null, error: '' })
  })
  return { ids, copies: [...copies.filter((n) => n.type === 'group'), ...copies.filter((n) => n.type !== 'group')] }
}

function remapEdges(edges: Edge[], ids: Map<string, string>, incoming: boolean): Edge[] {
  return edges.filter((e) => ids.has(e.target) && (incoming || ids.has(e.source))).map((e) => {
    const source = ids.get(e.source) ?? e.source
    const target = ids.get(e.target)!
    return { ...e, id: edgeId(source, target), source, target, selected: false }
  })
}

function copySelected(offset: XYPosition, withEdges: boolean) {
  const picked = withChildren(selectedNodes())
  const { edges } = useReel.getState()
  const { ids, copies } = cloneNodes(picked, offset)
  return { copies, extra: withEdges ? remapEdges(edges, ids, true) : [] }
}

function topBounds(list: ReelNode[], nodes: ReelNode[]) {
  const ids = new Set(list.map((n) => n.id))
  const top = list.filter((n) => !n.parentId || !ids.has(n.parentId)).map((n) => { const p = absolute(n, nodes); const [w, h] = size(n); return { ...p, w, h } })
  return { x: Math.min(...top.map((b) => b.x)), y: Math.min(...top.map((b) => b.y)), r: Math.max(...top.map((b) => b.x + b.w)), b: Math.max(...top.map((b) => b.y + b.h)) }
}

export function duplicate(at?: XYPosition) {
  const picked = withChildren(selectedNodes())
  if (!picked.length) return
  const box = topBounds(picked, useReel.getState().nodes)
  const offset = at ? { x: at.x - (box.x + box.r) / 2, y: at.y - (box.y + box.b) / 2 } : { x: 0, y: box.b - box.y + 60 }
  const { copies, extra } = copySelected(offset, true)
  const { nodes, edges, setGraph } = useReel.getState()
  setGraph([...nodes.map((n) => ({ ...n, selected: false })), ...copies], [...edges, ...extra])
}

export function duplicateNode(node: ReelNode) {
  const { nodes, edges, setGraph } = useReel.getState()
  if (node.type === 'group') {
    setGraph(nodes.map((n) => ({ ...n, selected: n.id === node.id })), edges)
    return duplicate()
  }
  const { ids, copies } = cloneNodes([node], { x: 0, y: size(node)[1] + NODE_GAP })
  setGraph([...nodes.map((n) => ({ ...n, selected: false })), ...copies], [...edges, ...remapEdges(edges, ids, true)])
}

export function stamp(withEdges: boolean) {
  const { copies, extra } = copySelected({ x: 0, y: 0 }, withEdges)
  if (!copies.length) return
  const { nodes, edges, setGraph } = useReel.getState()
  setGraph([...copies.map((n) => ({ ...n, selected: false })), ...nodes], [...edges, ...extra])
}

let clipboard: { nodes: ReelNode[]; edges: Edge[] } = { nodes: [], edges: [] }

export function copyNodes(list: ReelNode[]) {
  const { nodes, edges } = useReel.getState()
  const picked = withChildren(list)
  const ids = new Set(picked.map((n) => n.id))
  clipboard = {
    nodes: picked.map((n) => (n.parentId && ids.has(n.parentId) ? n : { ...n, parentId: undefined, position: absolute(n, nodes) })),
    edges: edges.filter((e) => ids.has(e.source) && ids.has(e.target)),
  }
}

export const copySelection = () => copyNodes(selectedNodes())

export function pasteAt(at: XYPosition) {
  if (!clipboard.nodes.length) return false
  const { nodes, edges, setGraph } = useReel.getState()
  const top = clipboard.nodes.filter((n) => !n.parentId).map((n) => n.position)
  const cx = (Math.min(...top.map((p) => p.x)) + Math.max(...top.map((p) => p.x))) / 2
  const cy = (Math.min(...top.map((p) => p.y)) + Math.max(...top.map((p) => p.y))) / 2
  const { ids, copies } = cloneNodes(clipboard.nodes, { x: at.x - cx, y: at.y - cy })
  setGraph([...nodes.map((n) => ({ ...n, selected: false })), ...copies], [...edges, ...remapEdges(clipboard.edges, ids, false)])
  return true
}

function withChildren(list: ReelNode[]): ReelNode[] {
  const { nodes } = useReel.getState()
  const ids = new Set(list.map((n) => n.id))
  const kids = nodes.filter((n) => n.parentId && ids.has(n.parentId) && !ids.has(n.id))
  return [...list, ...kids]
}

export function groupNodes(ids: string[], name: string, scriptRef?: string, min = scriptRef ? 1 : 2): string | null {
  const { nodes, edges, setGraph } = useReel.getState()
  const old = scriptRef ? nodes.find((n) => n.type === 'group' && n.data.scriptRef === scriptRef) : undefined
  const members = new Set([...ids, ...nodes.filter((n) => old && n.parentId === old.id).map((n) => n.id)])
  const picked = nodes.filter((n) => members.has(n.id) && n.type !== 'group')
  if (picked.length < min) return null
  const boxes = picked.map((n) => { const p = absolute(n, nodes); const [w, h] = size(n); return { ...p, w, h } })
  const x = Math.min(...boxes.map((b) => b.x)) - GROUP_PAD
  const y = Math.min(...boxes.map((b) => b.y)) - GROUP_TOP
  const w = Math.max(...boxes.map((b) => b.x + b.w)) + GROUP_PAD - x
  const h = Math.max(...boxes.map((b) => b.y + b.h)) + GROUP_PAD - y
  const id = old?.id ?? newNodeId('group')
  const group: ReelNode = {
    id, type: 'group', position: { x, y }, style: { width: w, height: h }, selected: false,
    data: { name, prompt: '', model: '', settings: defaultSettings('group'), outputs: [], current: 0, text: '', job: null, error: '', scriptRef },
  }
  const rest = nodes.filter((n) => n.id !== old?.id).map((n): ReelNode => {
    if (!members.has(n.id)) return n
    const p = absolute(n, nodes)
    return { ...n, parentId: id, position: { x: p.x - x, y: p.y - y } }
  })
  setGraph([group, ...rest], edges)
  return id
}

export function fitGroup(id: string) {
  const { nodes, edges, setGraph } = useReel.getState()
  const boxes = nodes.filter((n) => n.parentId === id).map((n) => { const [w, h] = size(n); return { ...n.position, w, h } })
  if (!boxes.length) return
  const dx = Math.min(...boxes.map((b) => b.x)) - GROUP_PAD
  const dy = Math.min(...boxes.map((b) => b.y)) - GROUP_TOP
  const width = Math.max(...boxes.map((b) => b.x + b.w)) + GROUP_PAD - dx
  const height = Math.max(...boxes.map((b) => b.y + b.h)) + GROUP_PAD - dy
  setGraph(nodes.map((n): ReelNode => {
    if (n.id === id) return { ...n, position: { x: n.position.x + dx, y: n.position.y + dy }, width, height, style: { ...n.style, width, height } }
    return n.parentId === id ? { ...n, position: { x: n.position.x - dx, y: n.position.y - dy } } : n
  }), edges)
}

export function groupSelection() {
  const { nodes } = useReel.getState()
  const count = nodes.filter((n) => n.type === 'group').length + 1
  const id = groupNodes(nodes.filter((n) => n.selected && !n.parentId && n.type !== 'group').map((n) => n.id), `${t('node.group')} ${count}`)
  if (!id) return
  const { nodes: next, edges, setGraph } = useReel.getState()
  setGraph(next.map((n) => ({ ...n, selected: n.id === id })), edges)
}

export function ungroupSelection() {
  const { nodes, edges, setGraph } = useReel.getState()
  const groups = new Set(nodes.filter((n) => n.selected && n.type === 'group').map((n) => n.id))
  if (!groups.size) return
  setGraph(
    nodes.filter((n) => !groups.has(n.id)).map((n) => (n.parentId && groups.has(n.parentId)
      ? { ...n, parentId: undefined, position: absolute(n, nodes), className: undefined, style: undefined, selected: true }
      : n)),
    edges,
  )
}

export function connectSelection(): 'invalid' | 'linked' | 'connected' {
  const picked = selectedNodes().filter((n) => n.type !== 'group')
  if (picked.length !== 2) return 'invalid'
  const { edges, link, picked: order } = useReel.getState()
  const clicked = order.filter((id) => picked.some((n) => n.id === id))
  const [a, b] = clicked.length === 2 ? clicked : picked.map((n) => n.id)
  if (edges.some((e) => (e.source === a && e.target === b) || (e.source === b && e.target === a))) return 'linked'
  if (admitLink(a, b)) link(a, b)
  else if (admitLink(b, a)) link(b, a)
  else return 'invalid'
  return 'connected'
}

export function selectAll() {
  const { nodes, edges, setGraph } = useReel.getState()
  setGraph(nodes.map((n) => ({ ...n, selected: true })), edges)
}

export function tidy() {
  const { nodes, edges, setGraph } = useReel.getState()
  const top = nodes.filter((n) => !n.parentId)
  const owner = (id: string) => nodes.find((n) => n.id === id)?.parentId ?? id
  const links = edges.map((e) => [owner(e.source), owner(e.target)]).filter(([a, b]) => a !== b)
  const depth = new Map(top.map((n) => [n.id, 0]))
  for (let i = 0; i < top.length; i++) {
    let changed = false
    for (const [a, b] of links) {
      const d = (depth.get(a) ?? 0) + 1
      if (depth.has(b) && d > depth.get(b)! && d < top.length) { depth.set(b, d); changed = true }
    }
    if (!changed) break
  }
  const cols = new Map<number, ReelNode[]>()
  for (const n of top) cols.set(depth.get(n.id)!, [...(cols.get(depth.get(n.id)!) ?? []), n])
  const origin = { x: Math.min(...top.map((n) => n.position.x)), y: Math.min(...top.map((n) => n.position.y)) }
  const placed = new Map<string, XYPosition>()
  let x = origin.x
  for (const d of [...cols.keys()].sort((a, b) => a - b)) {
    const col = cols.get(d)!.sort((a, b) => a.position.y - b.position.y)
    let y = origin.y
    for (const n of col) {
      placed.set(n.id, { x, y })
      y += size(n)[1] + ROW_GAP
    }
    x += Math.max(...col.map((n) => size(n)[0])) + COL_GAP
  }
  if (top.every((n) => n.position.x === placed.get(n.id)!.x && n.position.y === placed.get(n.id)!.y)) return false
  useTidy.setState({ before: new Map(top.map((n) => [n.id, n.position])) })
  setGraph(nodes.map((n) => (placed.has(n.id) ? { ...n, position: placed.get(n.id)! } : n)), edges)
  return true
}

export const useTidy = create<{ before: Map<string, XYPosition> | null }>(() => ({ before: null }))

export function revertTidy() {
  const { before } = useTidy.getState()
  const { nodes, edges, setGraph } = useReel.getState()
  if (before) setGraph(nodes.map((n) => (before.has(n.id) ? { ...n, position: before.get(n.id)! } : n)), edges)
  useTidy.setState({ before: null })
}
