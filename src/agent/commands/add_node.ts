import { placeNode } from '../../canvas/placement'
import { currentOutput, editData, useReel, type NodePatch } from '../../canvas/store'
import { modelsFor, type Kind } from '../../generation/models'
import { defaultSettings } from '../../generation/settings'
import { needArgs, nodeFields, nodeOf, viewportCenter, type Args } from '../command'
import { useAgentMode } from '../modes'
import type { Direction } from '../../direction/direction'
import { lookName } from '../../direction/labels'

const KINDS = ['text', 'image', 'video', 'audio', 'script', 'edit', 'look']

export default (args: Args) => {
  needArgs(args, { kind: `one of ${KINDS.join(', ')}` }, '{"kind": "image", "prompt": "...", "inputs": ["<id>"]}')
  const kind = String(args.kind)
  if (!KINDS.includes(kind)) throw new Error(`kind must be one of ${KINDS.join(', ')}; got ${JSON.stringify(args.kind)}`)
  if (args.inputs != null && !Array.isArray(args.inputs)) throw new Error('inputs must be a list of node ids, e.g. "inputs": ["<id>"]')
  const real: Kind = kind === 'edit' ? 'video' : kind === 'look' ? 'style' : (kind as Kind)
  const inputs = ((args.inputs ?? []) as unknown[]).map(nodeOf)
  const near = args.near ? nodeOf(args.near) : null
  const given = args.x != null && args.y != null ? { x: Number(args.x), y: Number(args.y) } : null
  const linked = inputs.filter((n) => n.type === 'image' && currentOutput(n)).map((n) => n.id)
  const ctx = { model: modelsFor(real)[0]?.id ?? '', linked }
  // a smart edit starts from its own defaults (1080p), and the settings the agent asked for still win over them
  const blank: NodePatch = kind === 'edit' ? editData(args.name ?? undefined) : {}
  const data: NodePatch = { ...blank, ...nodeFields(args, real, blank.settings ?? defaultSettings(real), ctx) }
  if (args.url != null) {
    if (!['image', 'video', 'audio'].includes(kind) || !String(args.url).startsWith('/api/view?')) throw new Error('url must be an attached /api/view URL on an image, video or audio node')
    data.outputs = [String(args.url)]
  }
  const { preset } = useAgentMode.getState()
  if (real === 'script' && data.text && preset) data.settings = { ...defaultSettings(real), preset, ...data.settings }
  const { addNode, link } = useReel.getState()
  if (real === 'style') data.name ??= lookName((data.settings ?? {}) as Direction)
  const id = addNode(real, given ?? viewportCenter(), data)
  for (const src of inputs) link(src.id, id)
  const source = given ? null : near ?? inputs[0] ?? null
  const at = placeNode(id, source ? { near: source } : { at: given ?? viewportCenter() })
  const moved = given && (at.x !== given.x || at.y !== given.y)
  return { id, x: at.x, y: at.y, ...(moved ? { note: `moved from (${given.x}, ${given.y}) to the nearest free spot so it does not overlap other nodes` } : {}) }
}
