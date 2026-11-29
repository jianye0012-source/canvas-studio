import { describe, expect, it } from 'vitest'

import { cameraPrompt, gearLabel } from './camera'
import { COMPOSITIONS, PALETTES, RHYTHMS } from './catalog'
import { builtinPalette, categoriesFor, directionPrompt, hasCategory, isEmpty, mergeDirection, onlyCategory, palettePrompt, withoutCategory, type Direction } from './direction'
import { lookName, valueLabel } from './labels'
import { LOOKS, lookPreview } from './looks'

const teal = builtinPalette('teal-orange')!

describe('catalog', () => {
  it('ships complete entries', () => {
    expect(LOOKS.length).toBeGreaterThanOrEqual(20)
    for (const l of LOOKS) expect(lookPreview(l.id)).toMatch(/\.webp/)
    expect(PALETTES.length).toBeGreaterThanOrEqual(12)
    for (const p of PALETTES) expect(p.colors).toHaveLength(5)
    const kinds = ['thirds', 'centered', 'symmetry', 'diagonal', 'l-shape', 's-curve', 'frame-in-frame', 'leading-lines', 'triangle', 'negative-space', 'golden-spiral', 'layers']
    expect(COMPOSITIONS.map((c) => c.id)).toEqual(expect.arrayContaining(kinds))
    expect(RHYTHMS).toHaveLength(9)
    for (const list of [LOOKS, PALETTES, COMPOSITIONS, RHYTHMS]) expect(new Set(list.map((x) => x.id)).size).toBe(list.length)
  })

  it('offers rhythm on video only', () => {
    expect(categoriesFor('image')).toEqual(['style', 'palette', 'composition', 'camera'])
    expect(categoriesFor('video')).toContain('rhythm')
    expect(categoriesFor(undefined)).toContain('rhythm')
  })
})

describe('merging wired looks with the panel', () => {
  const wiredA = { id: 'y-a', direction: { style: 'noir', palette: teal, camera: { body: 'Arri Alexa 35', focal: 35 } } as Direction }
  const wiredB = { id: 'y-b', direction: { composition: 'thirds', style: 'anime-cel', rhythm: 'montage' } as Direction }

  it('takes each category from the first wired look that has it', () => {
    const { direction, from } = mergeDirection({}, [wiredA, wiredB])
    expect(direction).toEqual({ style: 'noir', palette: teal, composition: 'thirds', rhythm: 'montage', camera: { body: 'Arri Alexa 35', focal: 35 } })
    expect(from).toEqual({ style: 'y-a', palette: 'y-a', composition: 'y-b', rhythm: 'y-b', camera: 'y-a' })
  })

  it('lets the panel pick override per category and per camera field', () => {
    const own: Direction = { style: 'watercolor', camera: { focal: 85, aperture: 1.4 } }
    const { direction, from } = mergeDirection(own, [wiredA, wiredB])
    expect(direction.style).toBe('watercolor')
    expect(direction.camera).toEqual({ body: 'Arri Alexa 35', focal: 85, aperture: 1.4 })
    expect(from.style).toBeUndefined()
    expect(from.camera).toBe('y-a')
    expect(mergeDirection({ camera: { body: 'Super 8', lens: 'Helios 44', focal: 24, aperture: 8 } }, [wiredA]).from.camera).toBeUndefined()
  })

  it('merges style refinements field by field', () => {
    const { direction, from } = mergeDirection({ lighting: 'blue-hour' }, [wiredA])
    expect(direction).toMatchObject({ style: 'noir', lighting: 'blue-hour' })
    expect(from.style).toBe('y-a')
  })

  it('returns nothing without picks', () => {
    expect(mergeDirection()).toEqual({ direction: {}, from: {} })
    expect(isEmpty(mergeDirection().direction)).toBe(true)
  })
})

describe('category helpers', () => {
  const d: Direction = { style: 'noir', lighting: 'golden-hour', palette: teal, camera: { focal: 50 } }
  it('reads, keeps and drops categories', () => {
    expect(hasCategory(d, 'style')).toBe(true)
    expect(hasCategory(d, 'rhythm')).toBe(false)
    expect(hasCategory({ camera: {} }, 'camera')).toBe(false)
    expect(onlyCategory(d, 'style')).toEqual({ style: 'noir', lighting: 'golden-hour' })
    expect(withoutCategory(d, 'style')).toEqual({ palette: teal, camera: { focal: 50 } })
    expect(withoutCategory(d, 'camera')).not.toHaveProperty('camera')
  })

  it('labels picks and names look nodes', () => {
    expect(valueLabel(d, 'camera')).toBe('50mm')
    expect(valueLabel(d, 'palette')).toBeTruthy()
    expect(lookName({ composition: 'thirds' })).not.toBe(lookName({}))
    expect(lookName({ composition: 'thirds', style: 'noir' })).not.toBe(lookName({ composition: 'thirds' }))
    expect(gearLabel('aperture', 2.8)).toBe('f/2.8')
  })
})

describe('prompt text', () => {
  it('writes every category as its own sentence', () => {
    const text = directionPrompt({
      style: 'noir', lighting: 'golden-hour', styling: 'period-drama', palette: teal, composition: 'l-shape', rhythm: 'shot-reverse',
      camera: { body: 'Arri Alexa 35', lens: 'Cooke S4/i', focal: 85, aperture: 1.4 },
    }, 5)
    const lines = text.split('\n')
    expect(lines[0]).toMatch(/^Style: film noir: high-contrast black and white.+\. Apply this look to the scene as written: keep the same people, their number and age, and the same place\.$/)
    expect(lines[1]).toBe('Lighting: warm low golden hour sunlight with long shadows.')
    expect(lines[2]).toBe('Wardrobe and set: period drama costumes and props.')
    expect(lines[3]).toMatch(/^Colour palette: dark teal #0f4c5c, teal #1f8a8a, burnt orange #e36414/)
    expect(lines[4]).toMatch(/^Composition: L-shaped composition/)
    expect(lines[5]).toMatch(/^Camera: shot on Arri Alexa 35 \(.+\); Cooke S4\/i lens \(.+\); 85mm focal length \(.+\); f\/1\.4 \(.+\)\.$/)
    expect(lines[6]).toMatch(/^Editing: shot \/ reverse shot .+ Cut this 5-second clip into 5 shots/)
  })

  it('leaves out rhythm for pictures and unknown ids', () => {
    expect(directionPrompt({ rhythm: 'montage' })).toBe('')
    expect(directionPrompt({ composition: 'nope', style: 'gone' }, 5)).toBe('')
    expect(directionPrompt(undefined, 5)).toBe('')
  })

  it('writes only the camera fields that are picked', () => {
    expect(cameraPrompt({ focal: 24 })).toBe('Camera: 24mm focal length (wide view that keeps the surroundings in frame, slight stretch at the edges).')
    expect(cameraPrompt({})).toBe('')
    expect(cameraPrompt({ body: 'Unknown' })).toBe('')
  })

  it('names palette colours and ignores broken values', () => {
    expect(palettePrompt({ colors: ['#000000', 'red', '#ffffff'] })).toMatch(/^Colour palette: black #000000, white #ffffff\./)
    expect(palettePrompt({ colors: [] })).toBe('')
  })
})
