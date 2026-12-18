import type { Box } from './cull'

export interface GuideLine { axis: 'x' | 'y'; at: number; from: number; to: number }

export interface Hold { x?: number; y?: number }

interface Snap { at: number; shift: number }

const RELEASE = 1.5

const marks = (start: number, size: number) => [start, start + size, start + size / 2]

function solve(start: number, size: number, lines: number[], reach: number, held?: number): Snap | null {
  const own = marks(start, size)
  const shiftTo = (line: number) => own.reduce((best, m) => (Math.abs(line - m) < Math.abs(best) ? line - m : best), Infinity)
  if (held !== undefined && lines.includes(held)) {
    const shift = shiftTo(held)
    if (Math.abs(shift) < reach * RELEASE) return { at: held, shift }
  }
  let best: Snap | null = null
  for (const at of lines) {
    const shift = shiftTo(at)
    if (Math.abs(shift) < reach && (!best || Math.abs(shift) < Math.abs(best.shift))) best = { at, shift }
  }
  return best
}

export function alignDrag(moving: Box, targets: Box[], reach: number, held: Hold = {}) {
  const x = solve(moving.x, moving.w, targets.flatMap((b) => marks(b.x, b.w)), reach, held.x)
  const y = solve(moving.y, moving.h, targets.flatMap((b) => marks(b.y, b.h)), reach, held.y)
  const dx = x?.shift ?? 0
  const dy = y?.shift ?? 0
  const lines: GuideLine[] = []
  if (x) {
    const ends = targets.filter((b) => marks(b.x, b.w).includes(x.at)).flatMap((b) => [b.y, b.y + b.h])
    lines.push({ axis: 'x', at: x.at, from: Math.min(moving.y + dy, ...ends), to: Math.max(moving.y + dy + moving.h, ...ends) })
  }
  if (y) {
    const ends = targets.filter((b) => marks(b.y, b.h).includes(y.at)).flatMap((b) => [b.x, b.x + b.w])
    lines.push({ axis: 'y', at: y.at, from: Math.min(moving.x + dx, ...ends), to: Math.max(moving.x + dx + moving.w, ...ends) })
  }
  return { dx, dy, lines, held: { x: x?.at, y: y?.at } as Hold }
}
