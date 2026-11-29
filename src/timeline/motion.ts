import type { TextAnimation, TextItem } from './model'

export interface Motion { opacity: number; dx: number; dy: number; scale: number; blur: number; reveal: number }

type Curve = [number, number, number, number]
type Frames = [number, Partial<Motion>][]

const EASE_OUT: Curve = [0, 0, 0.58, 1]
const EASE_IN_OUT: Curve = [0.42, 0, 0.58, 1]
const SPRING: Curve = [0.18, 0.89, 0.32, 1.28]

export const STILL: Motion = { opacity: 1, dx: 0, dy: 0, scale: 1, blur: 0, reveal: 1 }

export const DURATIONS: Record<TextAnimation, number> = {
  none: 0,
  fade: 0.3,
  'spring-up': 0.55,
  'blur-in': 0.3,
  'zoom-in': 0.6,
  'slide-left': 0.5,
  'slide-right': 0.5,
  'wipe-in': 0.6,
  pulse: 0.45,
  wave: 0.6,
}

const KEYFRAMES: Record<Exclude<TextAnimation, 'none'>, [Frames, Curve]> = {
  fade: [[[0, { opacity: 0 }], [1, { opacity: 1 }]], EASE_OUT],
  'spring-up': [[[0, { opacity: 0, dy: 28 }], [1, { opacity: 1, dy: 0 }]], SPRING],
  'blur-in': [[[0, { opacity: 0, blur: 14, scale: 1.06 }], [1, { opacity: 1, blur: 0, scale: 1 }]], EASE_OUT],
  'zoom-in': [[[0, { opacity: 0, scale: 1.12 }], [1, { opacity: 1, scale: 1 }]], EASE_OUT],
  'slide-left': [[[0, { opacity: 0, dx: 64 }], [1, { opacity: 1, dx: 0 }]], EASE_OUT],
  'slide-right': [[[0, { opacity: 0, dx: -64 }], [1, { opacity: 1, dx: 0 }]], EASE_OUT],
  'wipe-in': [[[0, { reveal: 0 }], [1, { reveal: 1 }]], EASE_IN_OUT],
  pulse: [[[0, { opacity: 0, scale: 0.92 }], [0.7, { opacity: 1, scale: 1.06 }], [1, { opacity: 1, scale: 1 }]], SPRING],
  wave: [[[0, { dy: 0 }], [0.5, { dy: -8 }], [1, { dy: 0 }]], EASE_IN_OUT],
}

function bezier([x1, y1, x2, y2]: Curve, x: number): number {
  const at = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3
  let lo = 0
  let hi = 1
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2
    if (at(x1, x2, mid) < x) lo = mid
    else hi = mid
  }
  return at(y1, y2, (lo + hi) / 2)
}

export function motionAt(item: TextItem, t: number): Motion {
  const anim = item.animation
  const p = anim ? Math.max(0, (t - item.startTime) / anim.duration) : 1
  if (!anim || anim.type === 'none' || p >= 1) return STILL
  const [frames, curve] = KEYFRAMES[anim.type]
  const i = Math.max(0, frames.findIndex(([at], j) => j > 0 && p <= at) - 1)
  const [a, from] = frames[i]
  const [b, to] = frames[i + 1]
  const e = bezier(curve, (p - a) / (b - a))
  const out = { ...STILL }
  for (const key of Object.keys(from) as (keyof Motion)[]) out[key] = from[key]! + (to[key]! - from[key]!) * e
  out.opacity = Math.max(0, Math.min(1, out.opacity))
  return out
}
