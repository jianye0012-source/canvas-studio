import type { ImageSettings } from './settings'
import { tasksOf, withPost, type Built } from './ops'
import { modelOf } from './models'

const GREEN = 'Place the subject on a perfectly flat, pure chroma-key green background (#00FF00), evenly lit, with no shadows, gradients or green on the subject itself.'

/** Models that return a real alpha channel when asked. */
const alphaCapable = (model: string | undefined) => !!model && /gpt-image/.test(modelOf(model)?.id ?? model)

/**
 * A transparent background: models that can, return alpha; the others paint the subject on chroma green, which the server keys out.
 * 4K goes to the model as its resolution.
 */
export async function finishImage(built: Built, { background }: ImageSettings): Promise<Built> {
  if (background !== 'transparent') return built
  const tasks = tasksOf(built)
  if (tasks.every((t) => alphaCapable(t.model))) return { ...built, task: tasks.map((t) => ({ ...t, params: { ...t.params, background: 'transparent' } })) }
  const green = { ...built, task: tasks.map((t) => ({ ...t, params: { ...t.params, prompt: `${t.params.prompt ?? ''}\n${GREEN}` } })) }
  return withPost(green, { chromakey: { color: '0x00FF00', similarity: 0.32, blend: 0.08 } })
}
