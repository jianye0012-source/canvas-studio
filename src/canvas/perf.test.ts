import { describe, expect, it } from 'vitest'

import { setProgress } from '../generation/progress'
import { promptSignature } from './derived'
import { useReel, type ReelNode } from './store'

const image = (id: string, prompt: string, extra: Record<string, unknown> = {}) => ({
  id,
  type: 'image',
  position: { x: 0, y: 0 },
  data: { name: id, prompt, model: '', settings: {}, outputs: ['/api/view?filename=a.png'], current: 0, text: '', job: null, error: '', ...extra },
}) as unknown as ReelNode

describe('the canvas stays out of the way of a running job', () => {
  it('keeps generation progress out of the canvas store', () => {
    let writes = 0
    const stop = useReel.subscribe(() => writes++)
    try {
      for (let i = 0; i < 60; i++) setProgress('prompt-1', i / 60)
    } finally {
      stop()
    }
    expect(writes).toBe(0)
  })

  it('keeps the prompt signature still while nodes only move', () => {
    const nodes = [image('a', 'a cat'), image('b', 'a dog')]
    const sig = promptSignature(nodes, [])
    const moved = nodes.map((n) => ({ ...n, position: { x: 40, y: 40 } }) as ReelNode)
    expect(promptSignature(moved, [])).toBe(sig)
    const renamed = [{ ...moved[0], data: { ...moved[0].data, name: 'Renamed' } } as ReelNode, moved[1]]
    expect(promptSignature(renamed, [])).not.toBe(sig)
  })
})
