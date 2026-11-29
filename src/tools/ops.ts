import type { NodeOf, ReelNode } from '../canvas/store'
import type { Need, Inputs } from '../generation/generate'
import type { MediaKind } from '../generation/models'
import type { Built } from '../generation/ops'

export interface ToolOps {}

export type Op = ToolOps[keyof ToolOps]

type Needs = 'image' | 'video' | 'audio' | 'media' | null

type Args = Record<string, any>

export interface OpDef<K extends keyof ToolOps = keyof ToolOps, O extends MediaKind = MediaKind> {
  type: K
  output: O
  needs: Needs
  readsPrompt?: true
  missing?: (op: ToolOps[K], inputs: Inputs, typed: boolean) => Need | null
  build: (op: ToolOps[K], inputs: Inputs, extra: string, node: NodeOf<O>) => Built | Promise<Built>
  /** `links` names canvas nodes linked into the result before it runs, such as the edited frame a video edit carries through the clip. */
  agent?: { name: string; params: (p: Args) => ToolOps[K]; label?: (op: ToolOps[K]) => string | undefined; links?: (p: Args) => string[] }
}

const defs = Object.values(import.meta.glob<OpDef>('./*/*/op.ts', { eager: true, import: 'default' }))

export const OPS = Object.fromEntries(defs.map((d) => [d.type, d])) as { [K in keyof ToolOps]: OpDef<K> }

export const AGENT_TOOLS = Object.fromEntries(defs.filter((d) => d.agent).map((d) => [d.agent!.name, d]))

const defOf = (op: Op) => OPS[op.type] as unknown as OpDef

const SOURCE: Record<Exclude<Needs, null>, string> = { image: 'image', video: 'video', audio: 'audio', media: 'audio or video' }

function satisfied(needs: Needs, inputs: Inputs): boolean {
  if (needs === 'media') return inputs.videos.length > 0 || inputs.audios.length > 0
  return !needs || inputs[`${needs}s`].length > 0
}

export const readsPrompt = (op: Op) => !!defOf(op).readsPrompt

export const opOutput = (op: Op) => defOf(op).output

export function opMissing(op: Op, inputs: Inputs, typed: boolean): Need | null {
  const def = defOf(op)
  if (def.missing) return def.missing(op, inputs, typed)
  return satisfied(def.needs, inputs) ? null : 'media'
}

export async function opGraph(op: Op, inputs: Inputs, extra: string, node: ReelNode): Promise<Built> {
  const def = defOf(op)
  if (!satisfied(def.needs, inputs)) throw new Error(`connect a source ${SOURCE[def.needs!]} first`)
  return def.build(op, inputs, extra, node as NodeOf<MediaKind>)
}

export function agentOp(tool: string, params: Args): [Op, MediaKind, string | undefined, string[]] {
  const def = AGENT_TOOLS[tool]
  if (!def) throw new Error(`unknown tool ${tool}`)
  const op = def.agent!.params(params)
  return [op, def.output, def.agent!.label?.(op), def.agent!.links?.(params) ?? []]
}
