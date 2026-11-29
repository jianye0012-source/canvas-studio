import { describe, expect, it } from 'vitest'

import catalog from '../../assets/fonts.json'
import en from '../locales/timeline/en.json'
import zh from '../locales/timeline/zh.json'
import { PRESET_GROUPS, presetStyle, TEXT_PRESETS } from './textPresets'

describe('text style presets', () => {
  it('fill three groups with named presets in both languages', () => {
    for (const g of PRESET_GROUPS) expect(TEXT_PRESETS.filter((p) => p.group === g).length).toBeGreaterThanOrEqual(4)
    expect(new Set(TEXT_PRESETS.map((p) => p.id)).size).toBe(TEXT_PRESETS.length)
    for (const p of TEXT_PRESETS) {
      expect(en).toHaveProperty([`edit.preset.${p.id}`])
      expect(zh).toHaveProperty([`edit.preset.${p.id}`])
    }
  })

  it('use bundled fonts only', () => {
    const bundled = new Set(catalog.map((f) => f.family))
    const used = TEXT_PRESETS.flatMap((p) => (p.style.fontFamily ? [p.style.fontFamily] : []))
    expect(used.filter((f) => !bundled.has(f))).toEqual([])
  })

  it('replace the whole look of the previous preset', () => {
    const boxed = TEXT_PRESETS.find((p) => p.id === 'alertBanner')!
    const plain = TEXT_PRESETS.find((p) => p.id === 'outlined')!
    const style = { ...presetStyle(boxed), ...presetStyle(plain) }
    expect(style).toMatchObject({ presetId: 'outlined', backgroundOpacity: 0, strokeWidth: 4, fontFamily: undefined, fontWeight: 600 })
  })
})
