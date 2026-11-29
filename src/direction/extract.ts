import { extractPalette, type Swatch } from './color'

const SAMPLE = 96

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`could not load ${src}`))
    img.src = src
  })
}

export async function imagePalette(src: string, k = 5): Promise<Swatch[]> {
  const img = await loadImage(src)
  const scale = SAMPLE / Math.max(img.naturalWidth, img.naturalHeight, 1)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return []
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return extractPalette(ctx.getImageData(0, 0, canvas.width, canvas.height).data, k)
}
