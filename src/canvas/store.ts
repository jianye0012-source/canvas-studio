import { addEdge, applyEdgeChanges, applyNodeChanges, type Connection, type Edge, type EdgeChange, type Node, type NodeChange, type Viewport, type XYPosition } from '@xyflow/react'
import { create } from 'zustand'

import type { Board } from './board'
import { nodeIndex } from './derived'
import { swapMention } from './mentions'
import type { Composition, DirectorPanorama } from '../director3d/model'
import { shortId } from '../platform/id'
import type { PromptMark } from '../generation/marks'
import { t } from '../platform/i18n'
import type { SubjectLink } from '../library/library'
import type { Kind } from '../generation/models'
import { lastUse } from '../generation/lastUsed'
import { defaultSettings, type Settings, type SettingsOf } from '../generation/settings'
import type { Opening } from '../opening/store'
import type { Op } from '../tools/ops'
import type { Script } from '../script/script'
import type { Role } from '../storyboard/storyboard'
import type { AgentEditing, AiEditParams } from '../timeline/aiModes'
import type { Timeline } from '../timeline/model'

/** `loras` are the source clip's video LoRAs, chained onto the MiniMax H3 models of every step. */
export interface ChainPlan { kind: string; steps: number; data: unknown; loras?: { name: string; strength: number }[] }

interface ChainState { plan: ChainPlan; done: string[][]; prompt?: string; result?: string }

/** `target` is the node a smart edit export lands in, chosen when it starts. */
export interface Job { id: string; started: number; result: string; queue?: string[]; chain?: ChainState; target?: string }

type BaseData = {
  name: string
  prompt: string
  model: string
  outputs: string[]
  current: number
  text: string
  job: Job | null
  error: string
  /** a name given by the app as a locale key and its arguments: shown in the current language until the user renames the node */
  nameKey?: string[]
  /** the machine's own text of a failure, behind a details toggle */
  errorDetail?: string
  /** other machines that have what a failed job missed */
  retryOn?: string[]
  failedJob?: string
  genKey?: string
  aspect?: number
  panelSize?: [number, number]
  op?: Op
  scriptRef?: string
  marks?: PromptMark[]
  rating?: number
  ratings?: Record<string, number>
  favorite?: boolean
}

type MediaData = { subject?: SubjectLink; key?: boolean | Role }

/** `exported` is the node holding this edit's newest export. */
type EditData = { timeline?: Timeline; aiEdit?: Partial<AiEditParams>; agentEditing?: AgentEditing; exported?: string }

type KindData = {
  text: { versions?: string[]; bg?: string; size?: [number, number] }
  image: MediaData
  video: MediaData & { opening?: Opening; long?: [string, string][] }
  audio: MediaData & { clips?: boolean }
  /** cast: the screenplay's characters, scenes and props (JSON) a storyboard keeps to, sent to the model with the prompt but not shown in it */
  script: { script?: Script; accepted?: string; cast?: string }
  group: { board?: Board; shotNumbers?: boolean; preset?: string; color?: string }
  director3d: { composition?: Composition; cover?: string; coverRevision?: string; panorama?: DirectorPanorama }
  memo: { size?: [number, number]; bg?: string }
  style: Record<never, never>
}

type DataOf<K extends Kind> = BaseData & KindData[K] & { settings: SettingsOf[K] }

export type ReelNode =
  | Node<DataOf<'text'>, 'text'>
  | Node<DataOf<'image'>, 'image'>
  | Node<DataOf<'video'>, 'video'>
  | Node<DataOf<'audio'>, 'audio'>
  | Node<DataOf<'script'>, 'script'>
  | Node<DataOf<'group'>, 'group'>
  | Node<DataOf<'director3d'>, 'director3d'>
  | Node<DataOf<'memo'>, 'memo'>
  | Node<DataOf<'style'>, 'style'>

export type NodeOf<K extends Kind> = Extract<ReelNode, { type: K }>

export type EditNode = Node<DataOf<'video'> & EditData, 'video'>

export const isKind = <K extends Kind>(n: ReelNode | undefined, kind: K): n is NodeOf<K> => n?.type === kind

export const isMedia = (n: ReelNode | undefined): n is NodeOf<'image' | 'video' | 'audio'> => n?.type === 'image' || n?.type === 'video' || n?.type === 'audio'

export const isEdit = (n: ReelNode | undefined): n is EditNode => n?.type === 'video' && n.data.op?.type === 'concat'

export const kindOf = (n: ReelNode) => (isEdit(n) ? 'edit' : n.type)

type AnyFields = { [K in Kind]: (x: KindData[K]) => void }[Kind] extends (x: infer F) => void ? F : never

export type NodePatch = Partial<BaseData & AnyFields & EditData & { settings: Settings }>

export interface Project {
  name: string
  nodes: ReelNode[]
  edges: Edge[]
  viewport: Viewport
  rev?: number
}

interface State extends Project {
  id: string
  picked: string[]
  load: (id: string, project: Project) => void
  setName: (name: string) => void
  onNodesChange: (changes: NodeChange<ReelNode>[]) => void
  onEdgesChange: (changes: EdgeChange[]) => void
  onConnect: (c: Connection) => void
  setViewport: (v: Viewport) => void
  addNode: (kind: Kind, position: XYPosition, data?: NodePatch, id?: string) => string
  patch: (id: string, data: NodePatch) => void
  link: (source: string, target: string) => void
  moveLink: (target: string, source: string, onto: string) => void
  setGraph: (nodes: ReelNode[], edges: Edge[]) => void
}

const PREFIX: Record<Kind, string> = { text: 't', image: 'i', video: 'v', audio: 'a', group: 'g', script: 's', director3d: 'd', memo: 'm', style: 'y' }

export const newNodeId = (kind: Kind) => `${PREFIX[kind]}-${shortId()}`

function nextName(nodes: ReelNode[], kind: Kind): string {
  const base = t(`node.${kind}`)
  const used = new Set(nodes.filter((n) => n.type === kind).map((n) => n.data.name))
  let i = 1
  while (used.has(`${base} ${i}`)) i++
  return `${base} ${i}`
}

export const withData = (n: ReelNode, data: NodePatch) => ({ ...n, data: { ...n.data, ...data } }) as ReelNode

function unmention(nodes: ReelNode[], edges: Edge[], gone: Edge[]): ReelNode[] {
  const nameOf = (id: string) => nodes.find((n) => n.id === id)?.data.name ?? ''
  return nodes.map((n) => {
    const lost = gone.filter((e) => e.target === n.id)
    if (!lost.length || !n.data.prompt.includes('@')) return n
    const names = edges.filter((e) => e.target === n.id).map((e) => nameOf(e.source))
    const prompt = lost.reduce((text, e) => swapMention(text, names, nameOf(e.source), null), n.data.prompt)
    return prompt === n.data.prompt ? n : withData(n, { prompt })
  })
}

export const GROUP_Z = -1001

export const edgeId =(source: string, target: string) => `e-${source}-${target}`

export const useReel = create<State>((set, get) => ({
  id: '',
  name: '',
  nodes: [],
  edges: [],
  viewport: { x: 0, y: 0, zoom: 1 },
  picked: [],
  load: (id, project) => set({ id, ...project, nodes: project.nodes.map((n) => ({ ...n, selected: false })), picked: [] }),
  setName: (name) => set({ name }),
  onNodesChange: (changes) => {
    let picked = get().picked
    for (const c of changes) if (c.type === 'select') picked = c.selected ? [...picked.filter((id) => id !== c.id), c.id] : picked.filter((id) => id !== c.id)
    set({ nodes: applyNodeChanges(changes, get().nodes), picked })
  },
  onEdgesChange: (changes) => {
    const { nodes, edges } = get()
    const gone = changes.flatMap((c) => (c.type === 'remove' ? edges.filter((e) => e.id === c.id) : []))
    set({ edges: applyEdgeChanges(changes, edges), ...(gone.length && { nodes: unmention(nodes, edges, gone) }) })
  },
  onConnect: (c) => {
    if (!c.source || !c.target || c.source === c.target) return
    set({ edges: addEdge({ ...c, id: edgeId(c.source, c.target) }, get().edges) })
  },
  setViewport: (viewport) => set({ viewport }),
  addNode: (kind, position, data = {}, given) => {
    const id = given && !get().nodes.some((n) => n.id === given) ? given : newNodeId(kind)
    const node = {
      id,
      type: kind,
      position,
      selected: true,
      data: {
        name: nextName(get().nodes, kind),
        prompt: '',
        model: lastUse(kind).model || (kind === 'image' ? '@image' : kind === 'video' ? '@video' : kind === 'audio' ? '@speech' : ''),
        settings: lastUse(kind).ratio ? { ...defaultSettings(kind), ratio: lastUse(kind).ratio } as Settings : defaultSettings(kind),
        outputs: [],
        current: 0,
        text: '',
        job: null,
        error: '',
        ...data,
      },
    } as ReelNode
    set({ nodes: [...get().nodes.map((n) => (n.selected ? { ...n, selected: false } : n)), node] })
    return id
  },
  patch: (id, data) => set({ nodes: get().nodes.map((n) => (n.id === id ? withData(n, data) : n)) }),
  link: (source, target) => set({ edges: addEdge({ id: edgeId(source, target), source, target }, get().edges) }),
  moveLink: (target, source, onto) => {
    const edges = [...get().edges]
    const from = edges.findIndex((e) => e.target === target && e.source === source)
    const to = edges.findIndex((e) => e.target === target && e.source === onto)
    if (from < 0 || to < 0 || from === to) return
    edges.splice(to, 0, ...edges.splice(from, 1))
    set({ edges })
  },
  // `picked` mirrors `selected`, so a selection check is a length read instead of a scan of every node each frame
  setGraph: (nodes, edges) => set({ nodes, edges, picked: nodes.flatMap((n) => (n.selected ? [n.id] : [])) }),
}))

/** The save-time shape of a node, cached per node object: an unchanged node stays the same object between saves. */
const saved = new WeakMap<object, unknown>()
function plain<T extends { selected?: boolean; dragging?: boolean }>(item: T): T {
  let out = saved.get(item)
  if (!out) {
    const { selected: _selected, dragging: _dragging, ...rest } = item
    out = rest
    saved.set(item, out)
  }
  return out as T
}

export function persisted(): Project {
  const { name, nodes, edges, viewport } = useReel.getState()
  return { name, nodes: nodes.map(plain) as ReelNode[], edges: edges.map(plain) as Edge[], viewport }
}

export const nodeById = (id: string) => useReel.getState().nodes.find((n) => n.id === id)

export function kindNode<K extends Kind>(id: string, kind: K) {
  const n = nodeById(id)
  return isKind(n, kind) ? n : undefined
}

/** A new smart edit exports at 1080p when its clips allow it, rather than at the video model's own default. */
export const editData = (name = t('add.edit')): NodePatch => ({ op: { type: 'concat' }, name, settings: { ...defaultSettings('video'), resolution: '1080p' } })

const incoming = (() => {
  const cache = new WeakMap<Edge[], Map<string, string[]>>()
  return (edges: Edge[]) => {
    let map = cache.get(edges)
    if (!map) {
      map = new Map()
      for (const e of edges) {
        const list = map.get(e.target)
        if (list) list.push(e.source)
        else map.set(e.target, [e.source])
      }
      cache.set(edges, map)
    }
    return map
  }
})()

export function upstream(id: string): ReelNode[] {
  const { nodes, edges } = useReel.getState()
  const sources = incoming(edges).get(id)
  if (!sources?.length) return []
  const index = nodeIndex(nodes)
  return sources.map((s) => index.get(s)).filter((n): n is ReelNode => !!n)
}

export function currentOutput(node: ReelNode): string | null {
  return node.data.outputs[node.data.current] ?? node.data.outputs[0] ?? null
}
