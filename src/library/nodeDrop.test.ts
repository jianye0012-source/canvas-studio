import type { Node } from '@xyflow/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { media, node } from '../__tests__/graph'
import { serveReel } from '../__tests__/reelApi'
import { useReel } from '../canvas/store'
import { nodeDrag, nodeDragStart, nodeDragStop, useNodeDrop } from './nodeDrop'

const fox = { ...node('image', { name: 'Fox', outputs: [media('fox.png')] }), id: 'fox', position: { x: 10, y: 20 } }
const busy = { ...node('image', { outputs: [media('b.png')], job: { id: 'p', started: 1, result: '' } }), id: 'busy', position: { x: 0, y: 0 } }

let under: Element[] = []

beforeEach(() => {
  document.body.innerHTML = '<div data-asset-panel><div data-asset-folder="f1"><span id="row"></span></div><span id="blank"></span></div><span id="pane"></span>'
  Object.assign(document, { elementsFromPoint: () => under })
  useReel.setState({ nodes: [fox, busy], edges: [] })
})

afterEach(() => vi.mocked(fetch).mockReset())

const at = (id: string) => { under = [document.getElementById(id)!] }
const mouse = { clientX: 5, clientY: 5 } as MouseEvent
const drag = (x: number) => useReel.setState({ nodes: useReel.getState().nodes.map((n) => ({ ...n, position: { x, y: 0 } })) })

describe('dragging canvas nodes onto the asset drawer', () => {
  it('lights the folder row under the pointer, puts the nodes back and saves each savable node into that folder', async () => {
    const reel = serveReel()
    nodeDragStart([fox, busy] as Node[])
    drag(900)
    at('row')
    nodeDrag(mouse)
    expect(useNodeDrop.getState().hover).toBe('f1')
    expect(nodeDragStop(mouse)).toBe(true)
    expect(useNodeDrop.getState().hover).toBeNull()
    expect(useReel.getState().nodes.map((n) => n.position)).toEqual([{ x: 10, y: 20 }, { x: 0, y: 0 }])
    await vi.waitFor(() => expect(reel.items['media-assets']).toHaveLength(1))
    expect(reel.items['media-assets'][0]).toMatchObject({ name: 'Fox', folder: 'f1', cover: media('fox.png'), items: [{ type: 'image' }] })
  })

  it('puts the nodes back over the drawer outside a folder, and leaves a drop on the canvas alone', () => {
    const reel = serveReel()
    nodeDragStart([fox] as Node[])
    drag(900)
    at('blank')
    expect(nodeDragStop(mouse)).toBe(true)
    expect(useReel.getState().nodes[0].position).toEqual({ x: 10, y: 20 })
    nodeDragStart([fox] as Node[])
    drag(700)
    at('pane')
    expect(nodeDragStop(mouse)).toBe(false)
    expect(useReel.getState().nodes[0].position).toEqual({ x: 700, y: 0 })
    expect(reel.requests).toEqual([])
  })
})
