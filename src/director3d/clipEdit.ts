import { newId, type CharacterTrack, type Composition, type MotionClip } from './model'

const r2 = (n: number) => Math.round(n * 100) / 100

function withClips(c: Composition, trackId: string, fn: (clips: MotionClip[]) => MotionClip[]): Composition {
  return {
    ...c,
    animation: {
      ...c.animation,
      characterTracks: c.animation.characterTracks.map((tr): CharacterTrack => (tr.id === trackId ? { ...tr, motionClips: fn(tr.motionClips).sort((a, b) => a.start - b.start) } : tr)),
    },
  }
}

export const patchClip = (c: Composition, trackId: string, id: string, patch: Partial<MotionClip>) => withClips(c, trackId, (clips) => clips.map((m) => (m.id === id ? { ...m, ...patch } : m)))

export const deleteClip = (c: Composition, trackId: string, id: string) => withClips(c, trackId, (clips) => clips.filter((m) => m.id !== id))

export function splitClip(c: Composition, trackId: string, id: string, at: number): Composition {
  return withClips(c, trackId, (clips) => clips.flatMap((m) => {
    if (m.id !== id || at <= m.start + 0.05 || at >= m.end - 0.05) return [m]
    const played = (at - m.start) * (m.speed ?? 1) + (m.offset ?? 0)
    return [{ ...m, end: r2(at) }, { ...m, id: newId(), start: r2(at), offset: r2(played) }]
  }))
}

export function duplicateClip(c: Composition, trackId: string, id: string): Composition {
  return withClips(c, trackId, (clips) => {
    const m = clips.find((x) => x.id === id)!
    const length = m.end - m.start
    const start = r2(m.end)
    const end = r2(Math.min(c.animation.duration, start + length))
    const rest = clips.filter((x) => (x.layer ?? 0) !== (m.layer ?? 0) || x.locked || x.end <= start || x.start >= end)
    return end - start < 0.05 ? clips : [...rest, { ...m, id: newId(), start, end }]
  })
}
