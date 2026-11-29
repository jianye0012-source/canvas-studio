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

/** Live task states by id, fed by the socket and by polls. */
export const useTasks = create<Record<string, TaskState>>(() => ({}))

let listening = false
function listen() {
  if (listening) return
  listening = true
  onComfyEvent('cs-task', (data: TaskState) => {
    if (data?.id) useTasks.setState({ [data.id]: data })
  })
}

export async function submitTask(task: TaskSpec, client?: string): Promise<TaskState> {
  listen()
  const state = await must<TaskState>('/api/tasks', send('POST', { ...task, client }))
  useTasks.setState({ [state.id]: state })
  return state
}

export const cancelTask = (id: string) => must(`/api/tasks/${encodeURIComponent(id)}/cancel`, { method: 'POST' }).catch(() => null)

export async function taskState(id: string): Promise<TaskState | null> {
  const res = await fetch(`/api/tasks/${encodeURIComponent(id)}`, { cache: 'no-store' }).catch(() => null)
  if (!res?.ok) return null
  const state = (await res.json()) as TaskState
  useTasks.setState({ [id]: state })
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
