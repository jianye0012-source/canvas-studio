import { t } from '../platform/i18n'
import { emptyTimeline, syncSources, type Source } from '../timeline/model'
import { probe } from '../timeline/sources'
import { cellsOf, relayout } from './board'
import { absolute, fitGroup } from './commands'
import { BASE, EDIT_WIDTH } from './layout'
import { freeSpot } from './placement'
import { currentOutput, editData, isEdit, isKind, useReel, type NodeOf, type ReelNode } from './store'

const LINE = 8
const SPACE = 120

const byPlace = (a: ReelNode, b: ReelNode) => (Math.abs(a.position.y - b.position.y) > LINE ? a.position.y - b.position.y : a.position.x - b.position.x)

const groupsOf = (nodes: ReelNode[], ids: string[]) => nodes.filter((n): n is NodeOf<'group'> => ids.includes(n.id) && isKind(n, 'group')).sort(byPlace)

export const selectedGroups = (nodes = useReel.getState().nodes) => groupsOf(nodes, nodes.filter((n) => n.selected).map((n) => n.id))

export function mergeGroups(ids = selectedGroups().map((g) => g.id)): string | null {
  const { nodes, edges, setGraph } = useReel.getState()
  const groups = groupsOf(nodes, ids)
  if (groups.length < 2) return null
  const [keep, ...rest] = groups
  const gone = new Set(rest.map((g) => g.id))
  const order = groups.flatMap((g) => cellsOf(nodes, g.id).map((n) => n.id))
  const slot = new Map(order.map((id, i) => [id, i]))
  const board = !!keep.data.board
  const next = nodes.filter((n) => !gone.has(n.id)).map((n): ReelNode => {
    if (n.id === keep.id) return { ...n, selected: true }
    if (!n.parentId || !(gone.has(n.parentId) || n.parentId === keep.id)) return { ...n, selected: false }
    if (board) return { ...n, parentId: keep.id, selected: false, position: { x: slot.get(n.id)! * LINE * 2, y: 0 } }
    if (n.parentId === keep.id) return { ...n, selected: false }
    const p = absolute(n, nodes)
    return { ...n, parentId: keep.id, selected: false, className: undefined, style: undefined, measured: undefined, position: { x: p.x - keep.position.x, y: p.y - keep.position.y } }
  })
  setGraph(next, edges)
  if (board) relayout(keep.id)
  else fitGroup(keep.id)
  return keep.id
}

export const groupClips = (nodes: ReelNode[], id: string) => cellsOf(nodes, id).filter((n) => n.type === 'video' && !isEdit(n) && !!currentOutput(n))

export async function concatGroup(id: string): Promise<string | null> {
  const { nodes } = useReel.getState()
  const group = nodes.find((n) => n.id === id)
  const clips = groupClips(nodes, id)
  if (!group || !clips.length) return null
  const sources = await Promise.all(clips.map(async (n): Promise<Source> => ({ id: n.id, kind: 'video', ...(await probe(currentOutput(n)!)) })))
  const timeline = syncSources(emptyTimeline(), sources)
  const width = Number(group.style?.width ?? group.width ?? group.measured?.width ?? BASE)
  const at = freeSpot({ x: group.position.x + width + SPACE, y: group.position.y }, EDIT_WIDTH, BASE)
  const { addNode, link } = useReel.getState()
  const edit = addNode('video', at, { ...editData(t('groupOps.concatName', group.data.name)), timeline })
  for (const c of clips) link(c.id, edit)
  return edit
}

export function moveInGroup(id: string, step: number): boolean {
  const { nodes, edges, setGraph } = useReel.getState()
  const node = nodes.find((n) => n.id === id)
  if (!node?.parentId) return false
  const cells = cellsOf(nodes, node.parentId)
  const i = cells.findIndex((n) => n.id === id)
  const other = cells[i + step]
  if (!other) return false
  setGraph(nodes.map((n) => (n.id === id ? { ...n, position: other.position } : n.id === other.id ? { ...n, position: node.position } : n)), edges)
  relayout(node.parentId)
  return true
}

export const placeInGroup = (id: string) => {
  const { nodes } = useReel.getState()
  const node = nodes.find((n) => n.id === id)
  if (!node?.parentId) return null
  const cells = cellsOf(nodes, node.parentId)
  return { index: cells.findIndex((n) => n.id === id), count: cells.length }
}
