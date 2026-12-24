import { create } from 'zustand'

import { announce, leaveProject, loadProject, projectChannel, SaveConflict, saveProject } from './projects'
import { persisted, useReel, type Project } from './store'

const SAVE_MS = 600
const RETRY_MS = 3000

type Item = { id: string } & Record<string, any>

let id = ''
let base: Project = { name: '', nodes: [], edges: [], viewport: { x: 0, y: 0, zoom: 1 } }
let rev = 0
let view = ''
let failing = false
let retry = 0
let report: (saved: boolean) => void = () => {}

/** True from a failed save until the next save goes through. */
export const useUnsaved = create<boolean>(() => false)

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const graph = ({ name, nodes, edges }: Project) => JSON.stringify({ name, nodes, edges })

function pick(b: Record<string, any>, l: Record<string, any>, r: Record<string, any>) {
  const out: Record<string, any> = {}
  for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) out[k] = same(l[k], b[k]) ? r[k] : l[k]
  return out
}

function mergeItem(b: Item, l: Item, r: Item): Item {
  if (same(l, b)) return r
  if (same(r, b)) return l
  const out = pick(b, l, r) as Item
  if (l.data && r.data) out.data = pick(b.data ?? {}, l.data, r.data)
  return out
}

function mergeList<T extends Item>(b: T[], l: T[], r: T[]): T[] {
  const old = new Map(b.map((x) => [x.id, x]))
  const theirs = new Map(r.map((x) => [x.id, x]))
  if (same(b.map((x) => x.id), r.map((x) => x.id))) return l.map((x) => (old.has(x.id) ? mergeItem(old.get(x.id)!, x, theirs.get(x.id)!) : x) as T)
  const mine = new Map(l.map((x) => [x.id, x]))
  const kept = r.flatMap((x) => {
    const m = mine.get(x.id)
    const o = old.get(x.id)
    if (!m) return o ? [] : [x]
    return [(o ? mergeItem(o, m, x) : m) as T]
  })
  return [...kept, ...l.filter((x) => !theirs.has(x.id) && !old.has(x.id))]
}

function adopt(remote: Project) {
  const state = useReel.getState()
  const local = persisted()
  const nodes = mergeList(base.nodes, local.nodes, remote.nodes)
  const edges = mergeList(base.edges, local.edges, remote.edges)
  const name = local.name === base.name ? remote.name : local.name
  base = remote
  rev = remote.rev ?? 0
  if (graph({ ...local, name, nodes, edges }) === graph(local)) return
  const live = new Map(state.nodes.map((n) => [n.id, n]))
  const picked = new Set(state.edges.filter((e) => e.selected).map((e) => e.id))
  state.setName(name)
  state.setGraph(nodes.map((n) => ({ ...n, selected: live.get(n.id)?.selected, dragging: live.get(n.id)?.dragging })), edges.map((e) => ({ ...e, selected: picked.has(e.id) })))
}

const exclusive = (fn: () => Promise<void>) => (navigator.locks ? navigator.locks.request(`comfyreel-project-${id}`, fn) : fn())

async function refresh() {
  const remote = await loadProject(id)
  if (remote && (remote.rev ?? 0) !== rev) adopt(remote)
}

const dirty = (project: Project) => graph(project) !== graph(base) || JSON.stringify(project.viewport) !== view

export const pull = () => exclusive(refresh)

async function write(): Promise<void> {
  await refresh()
  const project = persisted()
  if (!dirty(project)) return
  try {
    rev = await saveProject(id, project, rev)
  } catch (e) {
    if (e instanceof SaveConflict) return write()
    throw e
  }
  base = { ...project, rev }
  view = JSON.stringify(project.viewport)
  announce(id, rev)
}

export async function flush() {
  if (!dirty(persisted())) return
  clearTimeout(retry)
  try {
    await exclusive(write)
  } catch {
    if (!failing) report(false)
    failing = true
    useUnsaved.setState(true, true)
    retry = window.setTimeout(() => void flush(), RETRY_MS)
    return
  }
  if (failing) report(true)
  failing = false
  useUnsaved.setState(false, true)
}

export function startSync(projectId: string, loaded: Project | null, onSaved: (saved: boolean) => void) {
  id = projectId
  report = onSaved
  base = loaded ?? { ...base, name: '', nodes: [], edges: [] }
  rev = loaded?.rev ?? 0
  view = JSON.stringify(useReel.getState().viewport)
  let timer = 0
  const save = () => void flush()
  const unsub = useReel.subscribe(() => {
    clearTimeout(timer)
    timer = window.setTimeout(save, SAVE_MS)
  })
  const channel = projectChannel(id)
  channel.onmessage = (e: MessageEvent<{ rev: number }>) => { if (e.data.rev > rev) pull().catch(() => {}) }
  const hidden = () => { if (document.hidden) save() }
  const leave = (e: BeforeUnloadEvent) => {
    const project = persisted()
    if (dirty(project)) leaveProject(id, project, rev)
    if (failing) e.preventDefault()
  }
  document.addEventListener('visibilitychange', hidden)
  addEventListener('beforeunload', leave)
  if (!loaded) save()
  return () => {
    unsub()
    clearTimeout(timer)
    channel.close()
    document.removeEventListener('visibilitychange', hidden)
    removeEventListener('beforeunload', leave)
    save()
  }
}
