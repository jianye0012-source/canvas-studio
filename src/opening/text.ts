import { loadFonts } from '../fonts/library'
import { t } from '../platform/i18n'
import { uuid } from '../platform/id'
import { loadImage, uploadCanvas } from '../platform/media'
import type { Overlay } from './store'
import type { TextItem } from '../timeline/model'
import { drawText, TEXT_STYLE } from '../timeline/text'

export const newText = (x: number, y: number): TextItem => ({
  id: uuid(), startTime: 0, endTime: 0, track: 0, text: t('op.textPlaceholder'),
  style: { ...TEXT_STYLE, color: '#ffffff', x, y, width: 90, letterSpacing: 0, lineHeight: 1.2 },
})

export function paint(ctx: CanvasRenderingContext2D, texts: TextItem[], overlay: Overlay | null, width: number, height: number, skip?: string) {
  if (overlay && overlay.opacity > 0) {
    ctx.save()
    ctx.globalAlpha = overlay.opacity / 100
    ctx.fillStyle = overlay.color
    ctx.fillRect(0, 0, width, height)
    ctx.restore()
  }
  for (const item of texts) if (item.id !== skip && item.text.trim()) drawText(ctx, item, width, height)
}

export async function mergeText(base: string, texts: TextItem[], overlay: Overlay | null): Promise<{ url: string; aspect: number }> {
  const img = await loadImage(base)
  const c = document.createElement('canvas')
  c.width = img.naturalWidth
  c.height = img.naturalHeight
  const ctx = c.getContext('2d')!
  ctx.drawImage(img, 0, 0)
  await loadFonts(texts.map((x) => x.style.fontFamily))
  paint(ctx, texts, overlay, c.width, c.height)
  return { url: await uploadCanvas(c, 'opening-text.png'), aspect: c.width / c.height }
}
