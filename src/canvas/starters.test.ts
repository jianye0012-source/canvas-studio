import { beforeEach, describe, expect, it } from 'vitest'

import { buildStarter, STARTER_IDS, starterKinds } from './starters'
import { isEdit, useReel } from './store'

beforeEach(() => useReel.setState({ nodes: [], edges: [] }))

describe('starter setups', () => {
  it.each(STARTER_IDS)('%s builds a linked group', (id) => {
    const ids = buildStarter(id, { x: 100, y: 200 })
    const { nodes, edges } = useReel.getState()
    expect(ids).toHaveLength(starterKinds(id).length)
    const target = ids[ids.length - 1]
    expect(edges.filter((e) => e.target === target).map((e) => e.source).sort()).toEqual(ids.slice(0, -1).sort())
    const group = nodes.find((n) => n.type === 'group')!
    expect(nodes.filter((n) => n.parentId === group.id).map((n) => n.id).sort()).toEqual([...ids].sort())
    const made = ids.map((i) => nodes.find((n) => n.id === i)!)
    expect(made.map((n) => (isEdit(n) ? 'edit' : n.type))).toEqual(starterKinds(id))
  })

  it('fills in the sample text and the music model', () => {
    const [text] = buildStarter('textToPicture', { x: 0, y: 0 })
    expect(useReel.getState().nodes.find((n) => n.id === text)!.data.text).toBe('starter.textToPicture.text')
    const [, audio] = buildStarter('pictureToMusic', { x: 0, y: 2000 })
    expect(useReel.getState().nodes.find((n) => n.id === audio)!.data.model).toBe('@music')
  })
})
