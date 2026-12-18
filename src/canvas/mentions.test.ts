import { beforeEach, describe, expect, it } from 'vitest'

import { canvas, node } from '../__tests__/graph'
import { swapMention } from './mentions'
import { edgeId, useReel } from './store'

beforeEach(() => useReel.setState({ nodes: [], edges: [] }))

describe('swapMention', () => {
  it('renames only the exact name, not a longer one that starts the same', () => {
    expect(swapMention('@Image 1 and @Image 10', ['Image 1', 'Image 10'], 'Image 1', 'Hero')).toBe('@Hero and @Image 10')
  })

  it('removes a mention with the space after it', () => {
    expect(swapMention('@Hero walks to @Hero ', ['Hero'], 'Hero', null)).toBe('walks to ')
  })
})

describe('removing a link', () => {
  it('takes the mention of the unlinked node out of the prompt', () => {
    const [hero, town] = [node('image', { name: 'Hero' }), node('image', { name: 'Town' }, 1)]
    const target = canvas(node('video', { prompt: '@Hero walks through @Town at dusk' }), [hero, town])
    useReel.getState().onEdgesChange([{ type: 'remove', id: edgeId(hero.id, target.id) }])
    expect(useReel.getState().nodes.find((n) => n.id === target.id)!.data.prompt).toBe('walks through @Town at dusk')
    expect(useReel.getState().edges).toHaveLength(1)
  })
})
