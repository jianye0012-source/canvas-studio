import { useBot } from '../agent/bot'
import { absolute, duplicate } from '../canvas/commands'
import { assetGroups } from '../script/entityRefs'
import { rightOf } from '../canvas/placement'
import { currentOutput, editData, isEdit, isKind, isMedia, upstream, useReel, type NodeOf, type ReelNode } from '../canvas/store'
import { emptyTimeline, syncSources } from '../timeline/model'
import { probe } from '../timeline/sources'

export const ROLES = ['character', 'scene', 'prop', 'other'] as const

export type Role = (typeof ROLES)[number]

const SHOT_REF = /:(shot|video|voice)/

const isAsset = (n: ReelNode) => !!n.data.scriptRef && !SHOT_REF.test(n.data.scriptRef)

export function tagOf(n: ReelNode): Role | null {
  const key = isMedia(n) && n.data.key
  return key === true ? 'other' : key || null
}

export function roleOf(n: ReelNode, nodes: ReelNode[]): Role | null {
  const tag = tagOf(n)
  if (tag || !isAsset(n)) return tag
  const [scriptId, assetId] = n.data.scriptRef!.split(':')
  const script = nodes.find((x): x is NodeOf<'script'> => x.id === scriptId && isKind(x, 'script'))?.data.script
  return (script && assetGroups(script).find(([, list]) => list.some((a) => a.id === assetId))?.[0]) || null
}

export function sortBoard(list: ReelNode[], nodes: ReelNode[]): ReelNode[] {
  const at = new Map(nodes.map((n, i) => [n.id, i]))
  return [...list].sort((a, b) => at.get(b.id)! - at.get(a.id)!)
}

export function addToChat(id: string) {
  const { nodes, edges, setGraph } = useReel.getState()
  setGraph(nodes.map((n) => (n.id === id ? { ...n, selected: true } : n)), edges)
  useBot.setState({ open: true })
}

export function duplicateBoardNode(id: string) {
  const { nodes, edges, setGraph } = useReel.getState()
  setGraph(nodes.map((n) => ({ ...n, selected: n.id === id })), edges)
  duplicate()
}

export function removeNode(id: string) {
  const { nodes, edges, setGraph } = useReel.getState()
  setGraph(nodes.filter((n) => n.id !== id), edges.filter((e) => e.source !== id && e.target !== id))
}

export async function editNode(videos: ReelNode[]): Promise<string> {
  const ids = videos.map((v) => v.id)
  const { nodes, addNode, link, patch } = useReel.getState()
  const same = (n: ReelNode) => {
    const ups = upstream(n.id).filter((u) => u.type === 'video').map((u) => u.id)
    return ups.length === ids.length && ids.every((id) => ups.includes(id))
  }
  const existing = nodes.find((n) => isEdit(n) && same(n))
  if (existing) return existing.id
  const anchor = videos.reduce((a, b) => (absolute(b).x > absolute(a).x ? b : a))
  const id = addNode('video', rightOf(anchor), editData())
  ids.forEach((v) => link(v, id))
  const sources = await Promise.all(videos.map(async (v) => ({ id: v.id, kind: 'video' as const, ...(await probe(currentOutput(v)!)) })))
  patch(id, { timeline: syncSources(emptyTimeline(), sources) })
  return id
}
