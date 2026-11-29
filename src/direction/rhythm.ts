import { RHYTHMS, type Rhythm } from './catalog'

const MIN_SHOT = 0.8

const round = (v: number) => Math.round(v * 10) / 10

export function rhythmShots(r: Rhythm, seconds: number): number[] {
  let shots = r.shots
  for (;;) {
    const scale = seconds / shots.reduce((a, b) => a + b, 0)
    const fitted = shots.map((s) => s * scale)
    if (shots.length === 1 || Math.min(...fitted) >= (r.min ?? MIN_SHOT)) return fitted
    shots = shots.slice(0, -1)
  }
}

const beatOf = (r: Rhythm, i: number, n: number) => r.beats[r.build ? Math.floor((i * (r.beats.length - 1)) / Math.max(1, n - 1)) : i % r.beats.length]

export function rhythmPrompt(id: string | undefined, seconds: number): string {
  const r = RHYTHMS.find((x) => x.id === id)
  if (!r) return ''
  const shots = rhythmShots(r, seconds)
  if (shots.length === 1) return `Editing: ${r.prompt}: one continuous ${seconds}-second shot with no cuts; ${r.beats[0]}.`
  let at = 0
  const parts = shots.map((s, i) => {
    const from = at
    at += s
    return `shot ${i + 1} (${round(from)}-${round(at)} s) ${beatOf(r, i, shots.length)}`
  })
  const cuts = parts.slice(1).map((_, i) => round(shots.slice(0, i + 1).reduce((a, b) => a + b, 0)))
  return `Editing: ${r.prompt}. Cut this ${seconds}-second clip into ${shots.length} shots with hard cuts at ${cuts.join(', ')} s: ${parts.join('; ')}.`
}
