import { interrupt, queuePrompt, waitForFiles } from '../platform/gateway/queue'
import { finishImage } from '../generation/finish'
import { tasksOf } from '../generation/ops'
import { editBase } from '../generation/base'

export const KEEP = 'Keep the same person and face identity, the same pose, framing, camera angle, lighting and plain background. Change nothing else.'

export async function editImage(image: string, prompt: string, reference?: string, onQueued?: (id: string, result: string) => void, size?: [number, number], cutout = false): Promise<string> {
  const base = await editBase({ image, prompt, refs: reference ? [reference] : [], size, tool: 'charEdit' })
  const built = cutout ? await finishImage(base, { ratio: 'auto', quality: 'standard', resolution: '1K', count: 1, background: 'transparent' }) : base
  const id = await queuePrompt(tasksOf(built)[0])
  onQueued?.(id, '')
  const [out] = await waitForFiles(id)
  return out
}

export const cancelEdit = (id: string) => interrupt(id)
