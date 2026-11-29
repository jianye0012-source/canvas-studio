import type { TaskSpec } from '../platform/gateway/tasks'
import { realModel } from './modelRef'

export const seed = () => Math.floor(Math.random() * 2 ** 31)

/** An image edit task: the first image is the one changed, the rest are references. */
export function editTask(image: string, prompt: string, refs: string[] = [], size?: [number, number], count = 1, model = ''): TaskSpec {
  return {
    kind: 'image',
    model: realModel(model, 'image'),
    params: { prompt, images: [image, ...refs], count, ...(size ? { width: size[0], height: size[1] } : {}) },
  }
}

export function t2iTask(prompt: string, [width, height]: [number, number], count = 1, model = ''): TaskSpec {
  return { kind: 'image', model: realModel(model, 'image'), params: { prompt, images: [], width, height, count } }
}

export function i2vTask(first: string, last: string | null, prompt: string, [width, height]: [number, number], seconds: number, model = ''): TaskSpec {
  return { kind: 'video', model: realModel(model, 'video'), params: { prompt, mode: last ? 'flf' : 'i2v', images: last ? [first, last] : [first], width, height, seconds } }
}
