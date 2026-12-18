import { beforeEach, describe, expect, it } from 'vitest'

import { canvas, node } from '../__tests__/graph'
import { renameNode } from './rename'
import { useReel } from './store'

const prompt = (id: string) => useReel.getState().nodes.find((n) => n.id === id)!.data.prompt

beforeEach(() => useReel.setState({ nodes: [], edges: [] }))

describe('renameNode', () => {
  it('renames the node and the mentions of it in the prompts it feeds', () => {
    const hero = node('image', { name: 'Image 1' })
    const other = node('image', { name: 'Image 10' }, 1)
    const target = canvas(node('video', { prompt: '@Image 1 walks to @Image 10, then @Image 1 waves' }), [hero, other])
    renameNode(hero.id, 'Hero')
    expect(useReel.getState().nodes.find((n) => n.id === hero.id)!.data.name).toBe('Hero')
    expect(prompt(target.id)).toBe('@Hero walks to @Image 10, then @Hero waves')
  })

  it('leaves prompts of nodes it does not feed alone', () => {
    const hero = node('image', { name: 'Image 1' })
    const loose = node('video', { prompt: 'like @Image 1' }, 5)
    useReel.setState({ nodes: [hero, loose], edges: [] })
    renameNode(hero.id, 'Hero')
    expect(prompt(loose.id)).toBe('like @Image 1')
  })

  it('keeps the name when the new one is empty', () => {
    const hero = node('image', { name: 'Image 1' })
    useReel.setState({ nodes: [hero], edges: [] })
    renameNode(hero.id, '')
    expect(useReel.getState().nodes[0].data.name).toBe('Image 1')
  })
})
