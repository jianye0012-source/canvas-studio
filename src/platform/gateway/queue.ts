import { create } from 'zustand'

import { cancelTask, submitTask, taskState, waitTask, type TaskSpec } from './tasks'
import { CLIENT_ID, clientReady } from './ws'

/**
 * The job queue the canvas uses, now backed by server tasks: a "prompt id" is a task id. The names stay from ComfyReel so
 * the job tracking code keeps working; there is one machine (this server), which runs each channel's tasks in parallel.
 */

export interface QueueState { running: string[]; pending: string[]; progress?: number }

export const setLan = (_ids: string[]) => {}
export const setTarget = (_next: string) => {}
export const targetHosts = (): string[] => ['local']

/** Kept for the job panel: tasks never wait on an unreachable machine any more. */
export const useUnreachable = create<Record<string, string>>(() => ({}))

export async function queuePrompt(task: TaskSpec, _on?: string): Promise<string> {
  await clientReady
  const state = await submitTask(task, CLIENT_ID)
  return state.id
}

export async function interrupt(promptId: string) {
  await cancelTask(promptId)
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Resolves once none of these cancelled tasks is queued or running any more. */
export async function untilStopped(ids: string[]) {
  for (let left = ids; left.length;) {
    const states = await Promise.all(left.map((id) => taskState(id)))
    left = left.filter((_, i) => states[i] && (states[i]!.status === 'queued' || states[i]!.status === 'running'))
    if (left.length) await sleep(1000)
  }
}

/** The task as ComfyUI history used to report it, for the few callers that read it. */
export async function promptHistory(promptId: string): Promise<any> {
  const s = await taskState(promptId)
  if (!s) return undefined
  return { status: { completed: s.status === 'done', status_str: s.status === 'failed' ? 'error' : s.status }, outputs: s.outputs, text: s.text, error: s.error }
}

export async function waitForFiles(promptId: string, _node?: string, _watch?: (queue: QueueState) => boolean, alive?: () => boolean): Promise<string[]> {
  const s = await waitTask(promptId, alive)
  if (!s.outputs.length && !s.text) throw new Error('the task produced no output')
  return s.outputs
}

export async function waitForText(promptId: string, _node?: string): Promise<string> {
  const s = await waitTask(promptId)
  return s.text ?? ''
}

/** Queue and wait in one: the output URLs of a task. */
export async function runAndWait(task: TaskSpec, alive?: () => boolean): Promise<string[]> {
  return waitForFiles(await queuePrompt(task), '', undefined, alive)
}
