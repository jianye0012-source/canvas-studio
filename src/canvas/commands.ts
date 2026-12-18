import type { Edge, XYPosition } from '@xyflow/react'

import { t } from '../platform/i18n'
import { nodeSize } from './layout'
import { edgeId, GROUP_Z, isKind, newNodeId, type ReelNode, useReel, withData } from './store'
import { admitLink } from '../generation/refs'
import { defaultSettings } from '../generation/settings'

const NODE_GAP = 100
const GROUP_PAD = 40
const GROUP_TOP = 80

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
  if (!picked.length) {
    const live = new Set(useReel.getState().nodes.map((n) => n.id))
    if (at && copied.nodes.some((n) => live.has(n.id))) pasteAt(at)
    return
  }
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

interface Clip { at: number; nodes: ReelNode[]; edges: Edge[] }

export const CLIP_MARK = 'comfyreel:canvas-clipboard'
const CLIP_KEY = 'comfyreel.clipboard'
const CLIP_DAYS = 3
const CLIP_CHARS = 4_500_000

let copied: Clip = { at: 0, nodes: [], edges: [] }

function shared(): Clip | null {
  try {
    const clip = JSON.parse(localStorage.getItem(CLIP_KEY) ?? 'null') as Clip | null
    return clip && Date.now() - clip.at < CLIP_DAYS * 86_400_000 ? clip : null
  } catch {
    return null
  }
}

function clip(): Clip {
  const other = shared()
  return other && other.at >= copied.at ? other : copied
}

export function copyNodes(list: ReelNode[]) {
  const { nodes, edges } = useReel.getState()
  const picked = withChildren(list)
  const ids = new Set(picked.map((n) => n.id))
  copied = {
    at: Date.now(),
    nodes: picked.map((n) => (n.parentId && ids.has(n.parentId) ? n : { ...n, parentId: undefined, position: absolute(n, nodes) })),
    edges: edges.filter((e) => ids.has(e.target)),
  }
  const json = JSON.stringify(copied)
  try {
    if (json.length > CLIP_CHARS) localStorage.removeItem(CLIP_KEY)
    else localStorage.setItem(CLIP_KEY, json)
  } catch {
    localStorage.removeItem(CLIP_KEY)
  }
}

export function markCopied() {
  document.addEventListener('copy', (e) => { e.clipboardData?.setData('text/plain', CLIP_MARK); e.preventDefault() }, { once: true, capture: true })
  document.execCommand('copy')
}

export function copySelection(): boolean {
  const picked = selectedNodes()
  if (picked.length) copyNodes(picked)
  return picked.length > 0
}

export function pasteAt(at: XYPosition, linked = false) {
  const clipboard = clip()
  if (!clipboard.nodes.length) return false
  const { nodes, edges, setGraph } = useReel.getState()
  const top = clipboard.nodes.filter((n) => !n.parentId).map((n) => n.position)
  const cx = (Math.min(...top.map((p) => p.x)) + Math.max(...top.map((p) => p.x))) / 2
  const cy = (Math.min(...top.map((p) => p.y)) + Math.max(...top.map((p) => p.y))) / 2
  const { ids, copies } = cloneNodes(clipboard.nodes, { x: at.x - cx, y: at.y - cy })
  const links = clipboard.edges.filter((e) => ids.has(e.source) || nodes.some((n) => n.id === e.source))
  setGraph([...nodes.map((n) => ({ ...n, selected: false })), ...copies], [...edges, ...remapEdges(links, ids, linked)])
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
    id, type: 'group', zIndex: GROUP_Z, position: { x, y }, style: { width: w, height: h }, selected: false,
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

/** After a resize: the frame grows back over any member it would cut off. */
export function coverGroup(id: string) {
  const { nodes, edges, setGraph } = useReel.getState()
  const group = nodes.find((n) => n.id === id)
  const boxes = nodes.filter((n) => n.parentId === id).map((n) => { const [w, h] = size(n); return { ...n.position, w, h } })
  if (!group || !boxes.length) return
  const [gw, gh] = [Number(group.width ?? group.style?.width ?? size(group)[0]), Number(group.height ?? group.style?.height ?? size(group)[1])]
  const dx = Math.min(0, Math.min(...boxes.map((b) => b.x)) - GROUP_PAD)
  const dy = Math.min(0, Math.min(...boxes.map((b) => b.y)) - GROUP_TOP)
  const width = Math.max(gw, Math.max(...boxes.map((b) => b.x + b.w)) + GROUP_PAD) - dx
  const height = Math.max(gh, Math.max(...boxes.map((b) => b.y + b.h)) + GROUP_PAD) - dy
  if (!dx && !dy && width === gw && height === gh) return
  setGraph(nodes.map((n): ReelNode => {
    if (n.id === id) return { ...n, position: { x: n.position.x + dx, y: n.position.y + dy }, width, height, style: { ...n.style, width, height } }
    return n.parentId === id ? { ...n, position: { x: n.position.x - dx, y: n.position.y - dy } } : n
  }), edges)
}

export function nextGroupName(): string {
  const taken = useReel.getState().nodes.filter((n) => n.type === 'group').map((n) => Number(n.data.name.startsWith(`${t('node.group')} `) ? n.data.name.slice(t('node.group').length + 1) : NaN))
  return `${t('node.group')} ${Math.max(0, ...taken.filter(Number.isInteger)) + 1}`
}

export function groupSelection() {
  const { nodes } = useReel.getState()
  const name = nextGroupName()
  const merged = new Set(nodes.filter((n) => n.selected && isKind(n, 'group') && !n.data.board && !n.data.scriptRef).map((n) => n.id))
  const loose = nodes.filter((n) => (n.selected && !n.parentId && n.type !== 'group') || (n.parentId && merged.has(n.parentId)))
  if (merged.size && loose.length > 1) {
    useReel.setState({ nodes: nodes.map((n) => ({ ...n, selected: merged.has(n.id) })) })
    ungroupSelection()
  }
  const id = groupNodes(loose.map((n) => n.id), name)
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
