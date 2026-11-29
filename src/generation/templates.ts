import type { Edge, XYPosition } from '@xyflow/react'
import { create } from 'zustand'

import { listItems, syncItems } from '../platform/gateway/userStore'
import { t } from '../platform/i18n'
import { shortId } from '../platform/id'
import { currentOutput, edgeId, newNodeId, useReel, withData, type NodePatch, type ReelNode } from '../canvas/store'

export interface Template {
  id: string
  name: string
  tags: string[]
  note: string
  cover: string
  nodes: ReelNode[]
  edges: Edge[]
  created: number
  updated: number
}

export const MAX_TAGS = 5
export const PRESET_MIME = 'application/x-comfyreel-preset'

export const useTemplates = create<{ list: Template[]; loaded: boolean }>(() => ({ list: [], loaded: false }))

export async function loadTemplates() {
  useTemplates.setState({ list: await listItems<Template>('templates'), loaded: true })
}

async function save(fn: (list: Template[]) => Template[]) {
  const before = await listItems<Template>('templates')
  const list = fn(before)
  await syncItems('templates', before, list)
  useTemplates.setState({ list, loaded: true })
}

function snapshot(groupId: string): Pick<Template, 'nodes' | 'edges'> {
  const { nodes, edges } = useReel.getState()
  const group = nodes.find((n) => n.id === groupId)!
  const kids = nodes.filter((n) => n.parentId === groupId)
  const ids = new Set([groupId, ...kids.map((n) => n.id)])
  const reset: NodePatch = { job: null, error: '', failedJob: undefined, preset: undefined }
  const clean = ({ selected: _, dragging: __, measured: ___, ...n }: ReelNode) => withData(n, reset)
  return {
    nodes: [clean({ ...group, position: { x: 0, y: 0 } }), ...kids.map(clean)],
    edges: edges.filter((e) => ids.has(e.source) && ids.has(e.target)).map(({ selected: _, ...e }) => e),
  }
}

export function coverOf(groupId: string): string {
  const kids = useReel.getState().nodes.filter((n) => n.parentId === groupId && n.type === 'image')
  return kids.map(currentOutput).find(Boolean) ?? ''
}

export async function createTemplate(groupId: string, meta: Pick<Template, 'name' | 'tags' | 'note' | 'cover'>) {
  const id = shortId()
  const now = Date.now()
  await save((list) => [{ id, ...meta, ...snapshot(groupId), created: now, updated: now }, ...list])
  useReel.getState().patch(groupId, { preset: id })
}

export async function updateTemplate(id: string, groupId: string) {
  await save((list) => list.map((tpl) => (tpl.id === id ? { ...tpl, ...snapshot(groupId), updated: Date.now() } : tpl)))
  useReel.getState().patch(groupId, { preset: id })
}

export const deleteTemplate = (id: string) => save((list) => list.filter((tpl) => tpl.id !== id))

export function applyTemplate(tpl: Template, at: XYPosition) {
  const { nodes, edges, setGraph } = useReel.getState()
  const ids = new Map(tpl.nodes.map((n) => [n.id, newNodeId(n.type!)]))
  const added = tpl.nodes.map((n) => {
    const copy = { ...n, id: ids.get(n.id)!, parentId: n.parentId ? ids.get(n.parentId) : undefined, position: n.parentId ? n.position : at, selected: !n.parentId }
    return n.parentId ? copy : withData(copy, { name: t('presets.groupName', tpl.name) })
  })
  const links = tpl.edges.map((e) => {
    const [source, target] = [ids.get(e.source)!, ids.get(e.target)!]
    return { ...e, id: edgeId(source, target), source, target }
  })
  setGraph([...nodes.map((n) => ({ ...n, selected: false })), ...added], [...edges, ...links])
  return added[0]
}
