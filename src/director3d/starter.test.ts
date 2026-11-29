import { describe, expect, it } from 'vitest'

import { besideOthers, starterComposition } from './ops'
import { newComposition, vec, type Character, type Composition } from './model'

const standing = (c: Composition, x: number, z: number): Composition => ({ ...c, characters: [...c.characters, { position: { x, y: 0, z } } as Character] })

describe('a new desk', () => {
  it('starts with one person at the origin and the main camera', () => {
    const c = starterComposition('Main')
    expect(c.characters).toHaveLength(1)
    expect(c.characters[0].position).toEqual(vec())
    expect(c.cameras).toHaveLength(1)
  })

  it('places each new person beside the others instead of on top of them', () => {
    let c = newComposition('Main')
    const spots = []
    for (let i = 0; i < 4; i++) {
      const at = besideOthers(c, vec())
      spots.push(at)
      c = standing(c, at.x, at.z)
    }
    expect(spots[0]).toEqual(vec())
    for (const [i, a] of spots.entries()) for (const b of spots.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(0.9)
    expect(Math.abs(spots[1].x) + Math.abs(spots[1].z)).toBeLessThanOrEqual(1)
  })
})
