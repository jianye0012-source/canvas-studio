import type { Built } from '../../generation/ops'
import { editBase } from '../../generation/base'
import { finishImage } from '../../generation/finish'

const LAYER = 'Cut out the foreground subject as its own layer: keep it exactly as it is and remove the background.'

/**
 * Layers of a picture. ComfyReel ran Qwen Image Layered; with cloud models the foreground is cut out as one transparent layer
 * (the background is made by erasing it in the next step of the split).
 */
export async function layersGraph(image: string, _count: number, extra: string): Promise<Built> {
  const prompt = [LAYER, extra.replace(/<bbox>[^<]*<\/bbox>/g, 'the marked region')].filter(Boolean).join('\n')
  return finishImage(await editBase({ image, prompt, tool: 'layers' }), { background: 'transparent', ratio: 'auto', quality: 'standard', resolution: '1K', count: 1 })
}
