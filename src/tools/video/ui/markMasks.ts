import { uploadCanvas } from '../../../platform/media'
import type { SubjectMark } from './SubjectMarks'

export function centerOf(m: SubjectMark): [number, number] {
  const pts = m.strokes.filter((s) => !s.erase).flatMap((s) => s.pts)
  return [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length]
}

export async function brushMask(m: SubjectMark, width: number, height: number): Promise<string> {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const g = c.getContext('2d')!
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.strokeStyle = '#fff'
  for (const s of m.strokes) {
    g.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over'
    g.lineWidth = s.width * width
    g.beginPath()
    s.pts.forEach(([x, y], i) => (i ? g.lineTo(x * width, y * height) : g.moveTo(x * width, y * height)))
    if (s.pts.length === 1) g.lineTo(s.pts[0][0] * width + 0.1, s.pts[0][1] * height)
    g.stroke()
  }
  return uploadCanvas(c, 'subject-mask.png')
}

export function boxMask([x, y, bw, bh]: [number, number, number, number], width: number, height: number): Promise<string> {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(x * width, y * height, bw * width, bh * height)
  return uploadCanvas(c, 'subject-mask.png')
}
