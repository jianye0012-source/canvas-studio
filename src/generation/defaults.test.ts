import { afterEach, describe, expect, it } from 'vitest'

import { atLeast, RESOLUTION_FLOOR, resolutionsFrom, useGenDefaults } from './defaults'
import { defaultSettings } from './settings'

afterEach(() => useGenDefaults.setState({ resolution: '2K', videoResolution: '720p' }))

describe('default resolution', () => {
  it('is where new image nodes start', () => {
    expect(defaultSettings('image').resolution).toBe('2K')
    useGenDefaults.setState({ resolution: '1K' })
    expect(defaultSettings('image').resolution).toBe('1K')
    expect(defaultSettings('video').resolution).toBe('720p')
    useGenDefaults.setState({ resolution: '4K' })
    expect(defaultSettings('image').resolution).toBe('4K')
  })

  it('has its own level for new video nodes', () => {
    useGenDefaults.setState({ videoResolution: '480p' })
    expect(defaultSettings('video').resolution).toBe('480p')
    expect(defaultSettings('image').resolution).toBe('2K')
  })

  it('is raised only to the floor a preset needs', () => {
    expect(atLeast('1K', RESOLUTION_FLOOR.panorama)).toBe('2K')
    expect(atLeast('4K', RESOLUTION_FLOOR.panorama)).toBe('4K')
    expect(atLeast('1K', RESOLUTION_FLOOR.storyboard)).toBe('1K')
    expect(resolutionsFrom('2K')).toEqual(['2K', '4K'])
    expect(resolutionsFrom(undefined)).toEqual(['1K', '2K', '4K'])
  })
})
