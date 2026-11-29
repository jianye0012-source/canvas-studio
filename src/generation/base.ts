import { mediaOp, type TaskSpec } from '../platform/gateway/tasks'
import { imageDims } from '../platform/media'
import type { Built } from './ops'
import { editTask, i2vTask, t2iTask } from './workflows'

/** A build on a base task, with what tools used to read off the ComfyUI graph. */
export interface Based extends Built {
  task: TaskSpec[]
}

/** `tool` names the calling tool (kept for the prompts it may have). `mark` paints a mask over the picture so the model sees what to change. */
interface EditBase { image: string; prompt: string; refs?: string[]; size?: [number, number]; count?: number; variants?: string[]; needs?: unknown[]; tool?: string; mark?: string; model?: string }

/** Image edit on the default image-editing model; the result comes back at the picture's own size unless a size is given. */
export async function editBase({ image, prompt, refs = [], size, count = 1, variants = [], mark, model }: EditBase): Promise<Based> {
  const source = mark ? (await mediaOp('image.mask-overlay', { src: image, mask: mark }))[0] : image
  const fit = size ?? await imageDims(image).catch(() => null)
  const texts = variants.length ? variants : [prompt]
  const task = texts.map((text) => ({
    ...editTask(source, text, refs, fit ?? undefined, variants.length ? 1 : count, model),
    ...(fit ? { post: { fit: { width: fit[0], height: fit[1], mode: 'cover' as const } } } : {}),
  }))
  return { task }
}

/** Text to image on the default image model. */
export async function t2iBase({ prompt, size, count = 1, model }: { prompt: string; size: [number, number]; count?: number; needs?: unknown[]; tool?: string; model?: string }): Promise<Based> {
  return { task: [t2iTask(prompt, size, count, model)] }
}

interface I2vBase { first: string; last: string | null; prompt: string; size: [number, number]; seconds: number; needs?: unknown[]; tool?: string; model?: string }

/** Image to video (first and last frame) on the default video model. */
export async function i2vBase({ first, last, prompt, size, seconds, model }: I2vBase): Promise<Based> {
  return { task: [i2vTask(first, last, prompt, size, seconds, model)] }
}
