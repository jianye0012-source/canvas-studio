import { describe, expect, it } from 'vitest'

import canvas from '../../server/agent/tools/canvas.ts?raw'
import type { Kind } from './models'
import { defaultSettings, REQUIRED, SETTING_KEYS } from './settings'

const KINDS = Object.keys(SETTING_KEYS) as Kind[]
const doc = canvas.slice(canvas.indexOf('const SETTINGS = {'), canvas.indexOf('const NODE_FIELDS = {'))

describe('settings', () => {
  it.each(KINDS)('keeps %s defaults within its keys and fills every required key', (kind) => {
    const defaults = defaultSettings(kind)
    for (const key of Object.keys(defaults)) expect(SETTING_KEYS[kind]).toContain(key)
    for (const key of REQUIRED[kind]) expect(defaults).toHaveProperty(key)
  })

  it('gives every kind its own defaults', () => {
    expect(defaultSettings('image')).toEqual({ ratio: '16:9', quality: 'standard', resolution: '2K', count: 1 })
    expect(defaultSettings('video')).toEqual({ ratio: '16:9', quality: 'standard', resolution: '720p', count: 1, duration: 5 })
    expect(defaultSettings('audio')).toMatchObject({ duration: 30 })
    expect(defaultSettings('script')).toEqual({ ratio: '16:9' })
    expect(defaultSettings('text')).toEqual({})
    expect(defaultSettings('image')).not.toBe(defaultSettings('image'))
  })

  it.each(KINDS.flatMap((kind) => SETTING_KEYS[kind].map((key) => [kind, key] as const)))('documents %s setting %s for the agent', (_, key) => {
    expect(doc).toMatch(new RegExp(`\\b${key}\\b`))
  })
})
