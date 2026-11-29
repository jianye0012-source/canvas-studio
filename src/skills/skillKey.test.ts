import { describe, expect, it } from 'vitest'

import { newKey, useSkills } from './skills'

describe('newKey', () => {
  it('turns a skill name into a readable slash command, numbered when taken', () => {
    useSkills.setState({ mine: [] })
    expect(newKey('Write a Scene')).toBe('write-a-scene')
    expect(newKey('写 剧本')).toBe('写-剧本')
    useSkills.setState({ mine: [{ id: '写-剧本' }] as never })
    expect(newKey('写 剧本')).toBe('写-剧本-2')
  })
})
