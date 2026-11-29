import { lang } from '../../../platform/i18n'
import { ask } from '../../../platform/llm'
import { loadImage, uploadCanvas } from '../../../platform/media'
import { fill } from '../../../platform/prompt'
import namePrompt from '../prompts/subject-name.md?raw'

export const SYSTEM = fill(namePrompt)

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

export async function subjectName(src: string, mask: HTMLCanvasElement, box: { x: number; y: number; width: number; height: number }, language = lang): Promise<string> {
  const img = await loadImage(src)
  const pad = Math.round(0.2 * Math.max(box.width, box.height))
  const [x, y] = [Math.max(0, Math.round(box.x) - pad), Math.max(0, Math.round(box.y) - pad)]
  const [w, h] = [Math.min(img.naturalWidth, Math.round(box.x + box.width) + pad) - x, Math.min(img.naturalHeight, Math.round(box.y + box.height) + pad) - y]
  const crop = canvas(w, h)
  const g = crop.getContext('2d')!
  g.drawImage(img, x, y, w, h, 0, 0, w, h)
  const dim = canvas(w, h)
  const d = dim.getContext('2d')!
  d.fillStyle = 'rgba(0, 0, 0, 0.65)'
  d.fillRect(0, 0, w, h)
  d.globalCompositeOperation = 'destination-out'
  d.drawImage(mask, x, y, w, h, 0, 0, w, h)
  g.drawImage(dim, 0, 0)
  const url = await uploadCanvas(crop, 'element-subject.png')
  const words = language === 'zh' ? 'Simplified Chinese, 2 to 6 characters' : 'English, 1 to 3 words'
  const text = await ask(`What is the bright, highlighted subject in this image? Name it in ${words}.`, SYSTEM, [url])
  return text.split('\n')[0].replace(/^[\s"'“”「]+|[\s"'“”」。.,，:：!！]+$/g, '')
}
