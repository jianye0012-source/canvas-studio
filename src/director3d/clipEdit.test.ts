import { describe, expect, it } from 'vitest'

import { compile } from './agent/compile'
import { validate } from './agent/validate'
import { duplicateClip } from './clipEdit'
import { newComposition, type CharacterTrack, type Composition } from './model'
import { addMotionClip, trackFor } from './trackEdit'

const scene = (): Composition => compile(validate({ commands: [{ op: 'add_character', ref: 'hero', at: { x: 0, z: 0.5 } }] }), newComposition('Main'), {}).composition

const clipsOf = (c: Composition) => {
  const tr = trackFor(c.animation, c.characters[0].id)!.track as CharacterTrack
  return { id: tr.id, clips: tr.motionClips.map((m) => [m.motion, m.start, m.end, m.id] as const) }
}

describe('duplicateClip', () => {
  it('keeps a clip that already runs to the end of the timeline', () => {
    const base = scene()
    const c = addMotionClip(base, base.characters[0].id, 'walk', 0, 'Camera')
    const before = clipsOf(c)
    const after = clipsOf(duplicateClip(c, before.id, before.clips[0][3]))
    expect(after.clips).toEqual(before.clips)
  })

  it('places the copy right after the source', () => {
    const base = scene()
    const hero = base.characters[0].id
    const c = addMotionClip(addMotionClip(base, hero, 'walk', 4, 'Camera'), hero, 'wave', 1, 'Camera')
    const { id, clips } = clipsOf(c)
    const wave = clips.find((m) => m[0] === 'wave')!
    const out = clipsOf(duplicateClip(c, id, wave[3])).clips.filter((m) => m[0] === 'wave')
    expect(out.map((m) => [m[1], m[2]])).toEqual([[1, 4], [4, 7]])
  })
})
