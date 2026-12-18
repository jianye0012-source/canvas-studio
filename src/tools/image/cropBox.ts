export interface Box { x: number; y: number; w: number; h: number }

export const RATIOS = ['original', '1:1', '4:3', '3:4', '16:9', '9:16', 'free'] as const
export type Ratio = (typeof RATIOS)[number]
export type Grip = 'move' | 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se'
export const GRIPS: Grip[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
export const WHOLE: Box = { x: 0, y: 0, w: 1, h: 1 }
export const INSET: Box = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 }

const MIN_PX = 32

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function shapeOf(r: Ratio, dims: [number, number] | null): number | null {
  if (r === 'free' || !dims) return null
  if (r === 'original') return 1
  const [w, h] = r.split(':').map(Number)
  return (w / h) * (dims[1] / dims[0])
}

export function ratioBox(r: Ratio, dims: [number, number] | null): Box | null {
  const k = shapeOf(r, dims)
  if (!k) return null
  const [w, h] = k >= 1 ? [1, 1 / k] : [k, 1]
  return { x: (1 - w) / 2, y: (1 - h) / 2, w, h }
}

export function dragBox(grip: Grip, from: { x: number; y: number }, b: Box, p: { x: number; y: number }, k: number | null, frame: [number, number]): Box {
  if (grip === 'move') return { ...b, x: clamp(b.x + p.x - from.x, 0, 1 - b.w), y: clamp(b.y + p.y - from.y, 0, 1 - b.h) }
  const [west, north] = [grip.includes('w'), grip.includes('n')]
  const [wide, tall] = [west || grip.includes('e'), north || grip.includes('s')]
  const ax = west ? b.x + b.w : b.x
  const ay = north ? b.y + b.h : b.y
  const maxW = west ? ax : 1 - ax
  const maxH = north ? ay : 1 - ay
  let w = wide ? clamp(west ? ax - p.x : p.x - ax, Math.min(MIN_PX / frame[0], maxW), maxW) : b.w
  let h = tall ? clamp(north ? ay - p.y : p.y - ay, Math.min(MIN_PX / frame[1], maxH), maxH) : b.h
  if (k && grip.length === 2) {
    h = w / k
    if (h > maxH) [w, h] = [maxH * k, maxH]
  }
  return { x: west ? ax - w : b.x, y: north ? ay - h : b.y, w, h }
}
