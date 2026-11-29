import { endOf, SCALE_MAX, SCALE_MIN, type Clip, type Matrix, type Rect, type Timeline } from './model'

const IDENTITY: Matrix = [[1, 0, 0], [0, 1, 0]]

export const clampScale = (s: number) => Math.max(SCALE_MIN, Math.min(SCALE_MAX, s))
export const matrixOf = (c: Clip): Matrix => c.transform ?? IDENTITY
export const matrix = (s: number, x: number, y: number): Matrix => [[s, 0, x], [0, s, y]]

/** Where a w×h picture goes in an ow×oh frame: whole and centred, or (`cover`) filling it and cropped around the centre. */
export function fitRect(w: number, h: number, ow: number, oh: number, cover = false): Rect {
  if (w <= 0 || h <= 0) return { left: 0, top: 0, width: ow, height: oh }
  if (w / h <= ow / oh !== cover) {
    const width = Math.round((oh * w) / h)
    return { left: Math.round((ow - width) / 2), top: 0, width, height: oh }
  }
  const height = Math.round((ow * h) / w)
  return { left: 0, top: Math.round((oh - height) / 2), width: ow, height }
}

export function maskRect(r: Rect, mask: Clip['maskShape']): Rect {
  if (mask !== 'circle') return r
  const d = Math.min(r.width, r.height)
  return { left: r.left + (r.width - d) / 2, top: r.top + (r.height - d) / 2, width: d, height: d }
}

export const baseRect = (c: Clip, ow: number, oh: number, cover = false) => maskRect(fitRect(c.width, c.height, ow, oh, cover), c.maskShape)

export function placedRect(c: Clip, ow: number, oh: number, cover = false): Rect {
  const [[s, , x], [, , y]] = matrixOf(c)
  const b = baseRect(c, ow, oh, cover)
  return { left: x + b.left * s, top: y + b.top * s, width: b.width * s, height: b.height * s }
}

export function hits(c: Clip, ow: number, oh: number, x: number, y: number, cover = false): boolean {
  const r = placedRect(c, ow, oh, cover)
  if (x < r.left || x > r.left + r.width || y < r.top || y > r.top + r.height) return false
  if (c.maskShape !== 'circle') return true
  const k = r.width / 2
  return (x - r.left - k) ** 2 + (y - r.top - k) ** 2 <= k ** 2
}

export const visibleVideos = (tl: Timeline, t: number) => tl.clips
  .filter((c) => c.type === 'video' && !tl.videoTrackHiddenPerTrack[c.zIndex] && c.startTime <= t && t < endOf(c))
  .sort((a, b) => b.zIndex - a.zIndex)
