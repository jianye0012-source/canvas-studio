import type { Edge } from '@xyflow/react'
import { expect } from 'vitest'

import type { Kind } from '../generation/models'
import { defaultSettings } from '../generation/settings'
import { tasksOf, type Built } from '../generation/ops'
import { chainDef } from '../generation/chains'
import { useReel, type NodeOf, type NodePatch, type ReelNode } from '../canvas/store'

export const media = (name: string, w = 1280, h = 720, d = 5) => `/api/view?filename=${name}&subfolder=comfyreel&type=output&w=${w}&h=${h}&d=${d}`

/** A build runs something: at least one task, or a chain whose kind is defined. */
export function expectWired(built: Built) {
  if (built.chain) expect(chainDef(built.chain.kind)).toBeTruthy()
  else expect(tasksOf(built).length).toBeGreaterThan(0)
}

export async function expectBuilt(built: Built, _node: ReelNode) {
  expectWired(built)
}

const DEFAULT_MODEL: Partial<Record<Kind, string>> = { image: '@image', video: '@video', audio: '@speech' }

export function node<K extends Kind>(kind: K, data: NodePatch = {}, y = 0): NodeOf<K> {
  return {
    id: `${kind}-${y}-${Math.random().toString(36).slice(2, 7)}`,
    type: kind,
    position: { x: 0, y },
    data: { name: `${kind} ${y}`, prompt: '', model: DEFAULT_MODEL[kind] ?? '', settings: defaultSettings(kind), outputs: [], current: 0, text: '', job: null, error: '', ...data },
  } as NodeOf<K>
}

export function canvas<T extends ReelNode>(target: T, sources: ReelNode[] = []) {
  const edges: Edge[] = sources.map((s) => ({ id: `e-${s.id}-${target.id}`, source: s.id, target: target.id }))
  useReel.setState({ nodes: [...sources, target], edges })
  return target
}
