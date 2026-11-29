import { describe, expect, it, vi } from 'vitest'

import { label, named, shownName } from './derive'

vi.mock('../platform/i18n', () => ({ t: (key: string, ...args: string[]) => `${key}(${args.join(',')})` }))

describe('node names', () => {
  it('keeps an app-given name as its locale key, shown in the current language until the user renames it', () => {
    const data = named(label('tb.track', 'Clip 1'))
    expect(data).toEqual({ name: 'tb.track(Clip 1)', nameKey: ['tb.track', 'Clip 1'] })
    expect(shownName(data)).toBe('tb.track(Clip 1)')
    expect(shownName({ name: 'My cut' })).toBe('My cut')
    expect(named('Plain')).toEqual({ name: 'Plain' })
  })
})
