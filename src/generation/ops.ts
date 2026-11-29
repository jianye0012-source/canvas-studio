import type { Post, TaskSpec } from '../platform/gateway/tasks'
import { imageDims } from '../platform/media'
import { AUTO_RATIO, ratioOf } from './models'
import { fitArea } from '../platform/snap'
import { editBase } from './base'
import { fillPrompt, toolPrompt } from './toolPrompts'
import { INPAINT_PROMPT } from '../tools/image/prompts'
import type { ChainPlan } from '../canvas/store'

/**
 * What a node or tool runs: one task (or several run side by side, their outputs joined) on the server, or a chain of steps.
 * ComfyReel built ComfyUI graphs here; the server now calls the channel's model, or ffmpeg for local operations.
 */
export interface Built { task?: TaskSpec | TaskSpec[]; runOn?: string; chain?: ChainPlan }

export const chained = (chain: ChainPlan): Built => ({ chain })

export const tasksOf = (built: Built): TaskSpec[] => (built.task ? (Array.isArray(built.task) ? built.task : [built.task]) : [])

/** Adds post steps to every task of a build. */
export function withPost(built: Built, post: Post): Built {
  return { ...built, task: tasksOf(built).map((t) => ({ ...t, post: { ...t.post, ...post } })) }
}

const AREAS: Record<string, number> = { '1K': 1024 ** 2, '2K': 2048 ** 2, '4K': 4096 ** 2 }

/** Asks the model for a resolution and fits the result to the exact size. */
export function toResolution(built: Built, aspect: number, resolution: string): Built {
  const [width, height] = fitArea(aspect, AREAS[resolution] ?? AREAS['1K'], 16)
  return withPost({ ...built, task: tasksOf(built).map((t) => ({ ...t, params: { ...t.params, resolution, width, height } })) }, { fit: { width, height, mode: 'cover' } })
}

export const aspectOf = (ratio: string | undefined, w: number, h: number) => (!ratio || ratio === AUTO_RATIO ? w / h : ratioOf(ratio))

/** A masked edit: the model gets the picture with the area to change painted over, and only that area is pasted back. */
export async function maskedEdit(image: string, mask: string, refs: string[], count: number, prompt: string, tool?: string): Promise<Built> {
  const built = await editBase({ image, prompt: `${prompt}\nOnly change the area marked in translucent red; keep everything else exactly as it is, and remove the red marking.`, refs, count, tool, mark: mask })
  return withPost(built, { composite: { base: image, mask, feather: 16 } })
}

export async function inpaintGraph(image: string, op: { mask: string; refs?: string[]; count?: number; ratio?: string; resolution?: string }, prompt: string, tool = 'inpaint'): Promise<Built> {
  const built = await maskedEdit(image, op.mask, op.refs ?? [], op.count ?? 1, fillPrompt(toolPrompt('inpaint', INPAINT_PROMPT), { 0: prompt }), tool)
  if (op.resolution) {
    const [w, h] = await imageDims(image)
    return toResolution(built, aspectOf(op.ratio, w, h), op.resolution)
  }
  return built
}

/** A media task: a local ffmpeg operation on the server. */
export const mediaTask = (op: string, params: Record<string, unknown>, post?: Post): Built => ({ task: { kind: 'media', params: { op, ...params }, ...(post ? { post } : {}) } })
