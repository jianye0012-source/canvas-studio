import { describe, expect, it } from 'vitest'

import { colorName, extractPalette, HARMONIES, harmony, harmonyAngles, hexToRgb, hslHex, isHex, rgbToHex, rgbToHsl } from './color'

const hueOf = (hex: string) => rgbToHsl(hexToRgb(hex))[0]
const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b))

describe('colour conversions', () => {
  it('round-trips hex, rgb and hsl', () => {
    for (const hex of ['#000000', '#ffffff', '#0f4c5c', '#e36414', '#7a2cff', '#808080']) {
      expect(rgbToHex(hexToRgb(hex))).toBe(hex)
      expect(hslHex(...rgbToHsl(hexToRgb(hex)))).toBe(hex)
    }
  })

  it('reads hue, saturation and lightness', () => {
    expect(rgbToHsl([255, 0, 0])).toEqual([0, 1, 0.5])
    expect(rgbToHsl([0, 0, 255])[0]).toBe(240)
    expect(rgbToHsl([128, 128, 128])[1]).toBe(0)
  })

  it('checks hex strings', () => {
    expect(isHex('#a1B2c3')).toBe(true)
    expect(isHex('a1b2c3')).toBe(false)
    expect(isHex('#abc')).toBe(false)
    expect(isHex(12)).toBe(false)
  })

  it('names colours', () => {
    expect(colorName('#000000')).toBe('black')
    expect(colorName('#0f7f80')).toBe('teal')
    expect(colorName('#f28c18')).toBe('orange')
    expect(colorName('#f4f2e8')).toBe('off-white')
  })
})

describe('harmony rules', () => {
  const base = '#2f6fd0'
  it('makes five colours for every rule', () => {
    for (const rule of HARMONIES) {
      const colors = harmony(base, rule)
      expect(colors).toHaveLength(5)
      expect(colors.every(isHex)).toBe(true)
    }
  })

  it('keeps the base hue first and places the others by the rule', () => {
    const h = hueOf(base)
    expect(hueGap(hueOf(harmony(base, 'complementary')[0]), h)).toBeLessThan(2)
    expect(hueGap(hueOf(harmony(base, 'complementary')[2]), h + 180)).toBeLessThan(2)
    expect(hueGap(hueOf(harmony(base, 'triadic')[1]), h + 120)).toBeLessThan(2)
    expect(hueGap(hueOf(harmony(base, 'triadic')[2]), h + 240)).toBeLessThan(2)
    expect(hueGap(hueOf(harmony(base, 'split')[1]), h + 150)).toBeLessThan(2)
    for (const c of harmony(base, 'analogous')) expect(hueGap(hueOf(c), h)).toBeLessThanOrEqual(31)
    const mono = harmony(base, 'monochrome').map((c) => rgbToHsl(hexToRgb(c)))
    for (const [hue] of mono) expect(hueGap(hue, h)).toBeLessThan(3)
    expect(mono.map(([, , l]) => l)).toEqual([...mono.map(([, , l]) => l)].sort((a, b) => a - b))
  })

  it('lists the wheel angles a rule uses', () => {
    expect(harmonyAngles('complementary')).toEqual([0, 180])
    expect(harmonyAngles('triadic')).toEqual([0, 120, 240])
    expect(harmonyAngles('monochrome')).toEqual([0])
  })
})

describe('palette extraction', () => {
  const pixels = (parts: [[number, number, number], number][], alpha = 255) => {
    const out: number[] = []
    for (const [[r, g, b], n] of parts) for (let i = 0; i < n; i++) out.push(r + (i % 3), g, b - (i % 2), alpha)
    return Uint8ClampedArray.from(out)
  }

  it('finds the main colours ordered by area', () => {
    const swatches = extractPalette(pixels([[[20, 40, 200], 600], [[240, 120, 20], 300], [[250, 250, 250], 100]]), 3)
    expect(swatches.map((s) => colorName(s.color))).toEqual(['blue', 'orange', 'white'])
    expect(swatches[0].share).toBeCloseTo(0.6, 1)
    expect(swatches.reduce((a, s) => a + s.share, 0)).toBeCloseTo(1, 5)
  })

  it('skips transparent pixels and returns fewer colours for a flat picture', () => {
    expect(extractPalette(pixels([[[10, 10, 10], 50]], 0))).toEqual([])
    const flat = extractPalette(Uint8ClampedArray.from(Array.from({ length: 40 }, (_, i) => (i % 4 === 3 ? 255 : 90))), 5)
    expect(flat).toHaveLength(1)
    expect(flat[0]).toEqual({ color: '#5a5a5a', share: 1 })
  })
})
