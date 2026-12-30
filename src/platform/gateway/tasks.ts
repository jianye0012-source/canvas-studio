import { create } from 'zustand'

import { must, send } from './api'
import { onComfyEvent } from './ws'

/** What the server can run: a model call through a channel, or a local ffmpeg operation. */
export type TaskKind = 'image' | 'video' | 'speech' | 'music' | 'sfx' | 'transcribe' | 'depth' | 'media'

export interface Post {
  fit?: { width: number; height: number; mode?: 'cover' | 'contain' | 'stretch' }
  composite?: { base: string; mask: string; feather?: number; invert?: boolean }
  chromakey?: { color?: string; similarity?: number; blend?: number }
  trim?: { start?: number; end?: number }
  audio?: { voice?: { pitch?: number; intensity?: number; timbre?: number; effect?: string }; semitones?: number; db?: number; loudness?: number }
  soundtrack?: { src: string; mix?: boolean }
  /** a transparent picture laid over the result */
  overlay?: { src: string }
  /** the result video pasted onto a source video through a still mask */
  videoComposite?: { base: string; mask: string; feather?: number }
}

export interface TaskSpec {
  kind: TaskKind
  /** "channel::model"; empty uses the default model of the kind */
  model?: string
  params: Record<string, unknown>
  post?: Post
  label?: string
}

export type TaskStatus = 'queued' | 'running' | 'done' | 'failed' | 'cancelled'

export interface TaskState {
  id: string
  kind: TaskKind
  status: TaskStatus
  progress: number
  note?: string
  outputs: string[]
  text?: string
  meta?: Record<string, unknown>
  error?: string
  model?: string
}

const TERMINAL: ReadonlySet<TaskStatus> = new Set(['done', 'failed', 'cancelled'])

export const TERMINAL_KEEP = 200

/** Finished tasks are only a log: keep the newest few so a long session does not grow one state object per task. */
export function pruneTasks(ended: string[], keep = TERMINAL_KEEP): string[] {
  const over = ended.length - keep
  return over > 0 ? ended.slice(0, over) : []
}

/** Whether two reports say the same thing; the socket repeats a task on every progress tick and completion. */
export function sameTask(a: TaskState | undefined, b: TaskState): boolean {
  if (!a) return false
  return a.status === b.status && a.progress === b.progress && a.note === b.note && a.text === b.text
    && a.error === b.error && a.model === b.model && a.outputs.length === b.outputs.length
}

/** Live task states by id, fed by the socket and by polls. */
export const useTasks = create<Record<string, TaskState>>(() => ({}))

/** Ids of finished tasks, in the order they finished. */
const ended: string[] = []

/** Records one report: running tasks always update, finished ones are kept to a bounded history. */
export function learnTask(state: TaskState) {
  if (sameTask(useTasks.getState()[state.id], state)) {
    if (TERMINAL.has(state.status)) remember(state.id)
    return
  }
  useTasks.setState({ [state.id]: state })
  if (TERMINAL.has(state.status)) remember(state.id)
}

function remember(id: string) {
  if (!ended.includes(id)) ended.push(id)
  for (const gone of pruneTasks(ended)) {
    ended.splice(0, ended.length - TERMINAL_KEEP)
    useTasks.setState(({ [gone]: _, ...rest }) => rest, true)
  }
}

let listening = false
function listen() {
  if (listening) return
  listening = true
  onComfyEvent('cs-task', (data: TaskState) => {
    if (data?.id) learnTask(data)
  })
}

export async function submitTask(task: TaskSpec, client?: string): Promise<TaskState> {
  listen()
  const state = await must<TaskState>('/api/tasks', send('POST', { ...task, client }))
  learnTask(state)
  return state
}

export const cancelTask = (id: string) => must(`/api/tasks/${encodeURIComponent(id)}/cancel`, { method: 'POST' }).catch(() => null)

export async function taskState(id: string): Promise<TaskState | null> {
  const res = await fetch(`/api/tasks/${encodeURIComponent(id)}`, { cache: 'no-store' }).catch(() => null)
  if (!res?.ok) return null
  const state = (await res.json()) as TaskState
  learnTask(state)
  return state
}

const POLL_MS = 2500

export class TaskFailed extends Error {
  constructor(message: string, readonly status: TaskStatus) { super(message) }
}

/** Resolves with the finished task; rejects when it fails or is cancelled. Follows socket events and polls as a fallback. */
export function waitTask(id: string, alive: () => boolean = () => true): Promise<TaskState> {
  listen()
  return new Promise((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const settle = (s: TaskState | null | undefined) => {
      if (!s) return false
      if (s.status === 'done') { cleanup(); resolve(s); return true }
      if (s.status === 'failed' || s.status === 'cancelled') { cleanup(); reject(new TaskFailed(s.error || (s.status === 'cancelled' ? 'cancelled' : 'failed'), s.status)); return true }
      return false
    }
    const unsub = useTasks.subscribe((all) => { settle(all[id]) })
    const cleanup = () => { unsub(); clearTimeout(timer) }
    const tick = async () => {
      if (!alive()) { cleanup(); reject(new Error('cancelled')); return }
      const s = await taskState(id)
      if (!s) { cleanup(); reject(new Error('task lost')); return }
      if (!settle(s)) timer = setTimeout(tick, POLL_MS)
    }
    if (!settle(useTasks.getState()[id])) timer = setTimeout(tick, 300)
  })
}

/** Runs a task and returns its output URLs. */
export async function runTask(task: TaskSpec, alive?: () => boolean): Promise<string[]> {
  const s = await submitTask(task)
  return (await waitTask(s.id, alive)).outputs
}

/** Runs a local media operation (ffmpeg on the server) and returns its outputs. */
export const mediaOp = (op: string, params: Record<string, unknown>, post?: Post) => runTask({ kind: 'media', params: { op, ...params }, post })
