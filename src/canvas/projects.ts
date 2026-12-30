import { api, call, send } from '../platform/gateway/api'
import { t } from '../platform/i18n'
import { parseProject } from './parse'
import type { Project } from './store'

export const NAME_MAX = 20
export const CANVAS_NAME_MAX = 120

export interface ProjectEntry { id: string; name: string; updated: number; created: number; cover: string; rev: number; trashed?: number; customCover?: boolean }

export class SaveConflict extends Error {}

const url = (id: string, rest = '') => `/comfyreel/projects/${encodeURIComponent(id)}${rest}`

/** The saved project, or null for one that was never saved (a new canvas asks for it before its first save, so the request does not fail). */
/** A project request without an answer in this time fails, so it cannot hold the project's lock for good. */
const REQUEST_MS = 60000

export async function loadProject(id: string): Promise<Project | null> {
  const raw = await call<unknown>(url(id, '?optional=1'), { signal: AbortSignal.timeout(REQUEST_MS) })
  return raw === null ? null : parseProject(raw)
}

const mediaOf = (project: Project, kind: string) => project.nodes.flatMap((n) => (n.type === kind ? n.data.outputs : []))

export async function projectImages(id: string): Promise<string[]> {
  const project = await loadProject(id)
  return project ? [...new Set(mediaOf(project, 'image'))].reverse() : []
}

const edit = (id: string, fields: { name?: string; cover?: string | null; trashed?: boolean }) => call<ProjectEntry>(url(id), send('PATCH', fields))

export const setCover = (id: string, cover: string | null) => edit(id, { cover })

/** What one save changed, sent instead of the whole canvas. Mirrors the server's ProjectChanges. */
export interface ProjectChanges {
  base: number
  name?: string
  viewport?: Project['viewport']
  nodes?: Project['nodes']
  removed?: string[]
  order?: string[]
  edges?: Project['edges']
  edgesRemoved?: string[]
  edgeOrder?: string[]
}

export async function saveChanges(id: string, changes: ProjectChanges): Promise<number> {
  const res = await api(url(id, '/changes'), { ...send('POST', changes), signal: AbortSignal.timeout(REQUEST_MS) })
  if (res.status === 409) throw new SaveConflict(`project ${id} was changed elsewhere`)
  if (!res.ok) throw new Error(`save ${id} failed: ${res.status}`)
  return ((await res.json()) as ProjectEntry).rev
}

export async function saveProject(id: string, project: Project, base: number): Promise<number> {
  const res = await api(url(id), { ...send('PUT', { project, base }), signal: AbortSignal.timeout(REQUEST_MS) })
  if (res.status === 409) throw new SaveConflict(`project ${id} was changed elsewhere`)
  if (!res.ok) throw new Error(`save ${id} failed: ${res.status}`)
  return ((await res.json()) as ProjectEntry).rev
}

const KEEPALIVE_MAX = 65536

export function leaveProject(id: string, project: Project, base: number) {
  const init = send('PUT', { project, base })
  const keepalive = new TextEncoder().encode(init.body as string).length <= KEEPALIVE_MAX
  api(url(id), { ...init, keepalive }).catch(() => {})
}

const entries = async (trashed: boolean) => (await call<{ projects: ProjectEntry[] }>(`/comfyreel/projects${trashed ? '?trashed=1' : ''}`))?.projects ?? []

export const listProjects = () => entries(false)

export async function nextCanvasName() {
  const [head, tail] = t('project.numbered').split('{0}').map((s) => s.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const numbered = new RegExp(`^${head}\\s*(\\d+)\\s*${tail}$`)
  const max = Math.max(0, ...(await listProjects()).map((p) => Number(numbered.exec(p.name)?.[1] ?? 0)))
  return t('project.numbered', max + 1)
}

export const TRASH_DAYS = 30

export async function listTrash() {
  const list = await entries(true)
  const expired = list.filter((e) => Date.now() - e.trashed! > TRASH_DAYS * 86400000)
  for (const e of expired) await call(url(e.id), { method: 'DELETE' })
  return list.filter((e) => !expired.includes(e))
}

export const trashProject = (id: string) => edit(id, { trashed: true })

export const restoreProject = (id: string) => edit(id, { trashed: false })

/** Deletes a project from the trash for good. */
export const purgeProject = (id: string) => call(url(id), { method: 'DELETE' })

export const projectChannel = (id: string) => new BroadcastChannel(`comfyreel-project-${id}`)

export function announce(id: string, rev: number) {
  const channel = projectChannel(id)
  channel.postMessage({ rev })
  channel.close()
}

export async function renameProject(id: string, name: string) {
  const entry = await edit(id, { name })
  if (entry) announce(id, entry.rev)
}

/** `wrap` around `name`, with the name cut so the whole stays within the project name limit. */
export function fitName(name: string, wrap: (base: string) => string, max = NAME_MAX): string {
  const chars = Array.from(name)
  const room = Math.max(1, max - Array.from(wrap('')).length)
  return wrap(chars.length > room ? chars.slice(0, room).join('').trimEnd() : name)
}

export async function cloneName(name: string): Promise<string> {
  const used = new Set((await listProjects()).map((p) => p.name))
  let n = 1
  // a canvas name may be as long as the canvas switcher allows: the copy keeps the whole name
  const named = (k: number) => fitName(name, (base) => `${base}${t('node.copySuffix')}${k}`, CANVAS_NAME_MAX)
  while (used.has(named(n))) n++
  return named(n)
}

export async function duplicateProject(id: string, name: (original: string) => string | Promise<string>): Promise<{ id: string; name: string } | null> {
  const project = await loadProject(id)
  if (!project) return null
  const named = await name(project.name)
  const copy = await call<ProjectEntry>(url(id, '/duplicate'), send('POST', { name: named }))
  return copy && { id: copy.id, name: named }
}

function projectUrl(id: string | null, start?: string) {
  const url = new URL(location.href)
  if (id) url.searchParams.set('project', id)
  else url.searchParams.delete('project')
  if (start) url.searchParams.set('start', start)
  else url.searchParams.delete('start')
  return url
}

export const openProject = (id: string | null, start?: string) => location.assign(projectUrl(id, start))

export const openProjectTab = (id: string) => window.open(projectUrl(id), '_blank')
