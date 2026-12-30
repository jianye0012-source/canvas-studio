export type Span = [number, number]

export interface MusicPiece { start: number; in: number; out: number; volume_db: number; track: number; fade_in?: number; fade_out?: number }

const UNDER_DB = -12
const RAMP = 0.3
const HOLD = 1

function merged(speech: Span[], length: number): Span[] {
  const out: Span[] = []
  for (const [from, to] of [...speech].sort((a, b) => a[0] - b[0])) {
    const last = out.at(-1)
    const start = from <= HOLD ? 0 : from
    const end = to >= length - HOLD ? length : to
    if (start >= length) continue
    if (last && start - last[1] <= HOLD) last[1] = Math.max(last[1], end)
    else out.push([start, end])
  }
  return out
}

export function musicBed(speech: Span[], length: number): MusicPiece[] {
  const piece = (from: number, to: number, volume_db: number, track: number): MusicPiece => ({
    start: from, in: from, out: to, volume_db, track, ...(from > 0 ? { fade_in: RAMP } : {}), ...(to < length ? { fade_out: RAMP } : {}),
  })
  const pieces: MusicPiece[] = []
  let at = 0
  for (const [from, to] of merged(speech, length)) {
    if (from > at) pieces.push(piece(at, from, 0, 1))
    pieces.push(piece(from && from - RAMP, to < length ? to + RAMP : to, UNDER_DB, 2))
    at = to
  }
  if (at < length) pieces.push(piece(at, length, 0, 1))
  return pieces
}
