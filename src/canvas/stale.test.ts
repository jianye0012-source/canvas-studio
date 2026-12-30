import { describe, expect, it } from 'vitest'

import { inputKey } from '../generation/generate'
import { staleIds } from './stale'
import type { ReelNode } from './store'

const image = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  type: 'image',
  position: { x: 0, y: 0 },
  data: { name: id, prompt: 'a cat', model: '', settings: {}, outputs: ['/api/view?filename=a.png'], current: 0, text: '', job: null, error: '', ...extra },
}) as unknown as ReelNode

describe('staleIds', () => {
  it('marks a node whose inputs changed after it ran', () => {
    const ran = inputKey(image('i'))
    expect(staleIds([image('i', { genKey: ran })], []).has('i')).toBe(false)
    const edited = image('i', { genKey: ran })
    edited.data.prompt = 'a dog'
    expect(staleIds([edited], []).has('i')).toBe(true)
  })

  it('leaves out nodes that never ran or are running', () => {
    expect(staleIds([image('never')], []).size).toBe(0)
    expect(staleIds([image('busy', { genKey: '["old"]', job: { id: 'j', started: 1, result: '' } })], []).size).toBe(0)
  })

  it('fingerprints the graph once per change, and not at all while only positions move', () => {
    const noEdges: never[] = []
    const nodes = [image('a'), image('b')]
    expect(staleIds(nodes, noEdges)).toBe(staleIds(nodes, noEdges))
    // a drag frame copies every node but keeps its data: the inputs cannot have changed
    const dragged = nodes.map((n) => ({ ...n, position: { x: 10, y: 10 } }) as ReelNode)
    expect(staleIds(dragged, noEdges)).toBe(staleIds(dragged, noEdges))
    // editing a node replaces its data, which is a real change
    const edited: ReelNode[] = [{ ...nodes[0], data: { ...nodes[0].data, prompt: 'a dog' } } as ReelNode, nodes[1]]
    expect(staleIds(edited, noEdges)).not.toBe(staleIds(dragged, noEdges))
  })
})
