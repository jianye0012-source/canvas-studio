import type { XYPosition } from '@xyflow/react'

import { BASE } from '../canvas/layout'
import { currentOutput, isEdit, isKind, kindOf, nodeById, useReel, type NodePatch, type ReelNode } from '../canvas/store'
import { EMOTIONS } from '../generation/generate'
import { keyframesProblem, keyframeTimes, KEYFRAMES_MAX, KEYFRAMES_MIN, parseKeyframes, type Keyframe } from '../generation/keyframes'
import { AUTO_RATIO, durationsOf, VIDEO_COUNTS, type Kind } from '../generation/models'
import { parseShots, shotsTotal } from '../generation/shots'
import { defaultSettings, SETTING_KEYS, type Settings, type VideoSettings } from '../generation/settings'
import type { Direction } from '../direction/direction'
import { parseDirection } from '../direction/parse'

export type Args = Record<string, any>

export type Handler = (args: Args) => unknown

export const TEXT_LIMIT = 2000

export function nodeOf(id: unknown): ReelNode {
  const node = nodeById(String(id))
  if (!node) throw new Error(`no node ${JSON.stringify(id)}; call get_canvas for ids`)
  return node
}

/** Throws a message that names each missing field, what it takes and an example call, before a command touches the canvas. */
export function needArgs(args: Args, fields: Record<string, string>, example: string) {
  const missing = Object.keys(fields).filter((k) => args?.[k] == null || args[k] === '')
  if (missing.length) throw new Error(`missing ${missing.map((k) => `${k} (${fields[k]})`).join(', ')}; e.g. ${example}`)
}

export function describe(n: ReelNode) {
  const { data } = n
  const out = currentOutput(n)
  const script = isKind(n, 'script') ? n.data.script : undefined
  return {
    id: n.id,
    type: kindOf(n),
    name: data.name,
    x: Math.round(n.position.x), y: Math.round(n.position.y),
    width: Math.round(n.measured?.width ?? BASE), height: Math.round(n.measured?.height ?? BASE),
    group: n.parentId,
    prompt: data.prompt || undefined,
    text: data.text ? data.text.slice(0, TEXT_LIMIT) : undefined,
    text_length: data.text?.length > TEXT_LIMIT ? data.text.length : undefined,
    model: n.type === 'group' ? undefined : data.model,
    settings: n.type === 'group' || n.type === 'text' ? undefined : data.settings,
    tool: data.op && !isEdit(n) ? data.op : undefined,
    ...(isEdit(n) ? editState(n) : {}),
    output: out ?? undefined,
    outputs: data.outputs.length || undefined,
    running: data.job ? true : undefined,
    error: (data.errorDetail ? `${data.error} (${data.errorDetail})` : data.error) || undefined,
    script: script ? { title: script.title, shots: script.shots.length, characters: script.characters.map((c) => `${c.id} ${c.name}`) } : undefined,
  }
}

/** A smart edit keeps no output of its own: say whether its cut was exported, and into which node. */
function editState(n: ReelNode) {
  const { nodes, edges } = useReel.getState()
  const done = isEdit(n) && n.data.exported ? nodes.find((x) => x.id === n.data.exported) : undefined
  const out = done ?? edges.filter((e) => e.source === n.id).map((e) => nodes.find((x) => x.id === e.target)).filter((x) => x?.type === 'video' && currentOutput(x)).pop()
  return out ? { exported: { node: out.id, name: out.data.name, output: currentOutput(out) } } : { exported: false }
}

export function viewportCenter(): XYPosition {
  const { x, y, zoom } = useReel.getState().viewport
  return { x: (innerWidth / 2 - x) / zoom - BASE / 2, y: (innerHeight / 2 - y) / zoom - BASE / 2 }
}

function videoParts(raw: Args, current: VideoSettings, { model, linked }: Context): Args {
  if (raw.count !== undefined && !VIDEO_COUNTS.includes(raw.count)) throw new Error(`video count must be one of ${VIDEO_COUNTS.join(', ')}`)
  const max = durationsOf(model)[1]
  const out: Args = {}
  if ('shots' in raw) out.shots = parseShots(raw.shots, max)
  if (out.shots) out.duration = shotsTotal(out.shots)
  if ('keyframes' in raw) out.keyframes = parseKeyframes(raw.keyframes, linked)
  const mode = raw.mode ?? current.mode
  if (mode !== 'keyframes') return out
  if (current.mode !== 'keyframes') Object.assign(out, { ratio: raw.ratio ?? AUTO_RATIO, count: 1 })
  if (linked.length < KEYFRAMES_MIN || linked.length > KEYFRAMES_MAX) {
    throw new Error(`keyframes mode needs ${KEYFRAMES_MIN}-${KEYFRAMES_MAX} image nodes with a picture linked into the video; ${linked.length} linked`)
  }
  const listed: Keyframe[] = ('keyframes' in raw ? out.keyframes : current.keyframes) ?? []
  const slots: Keyframe[] = [...listed.filter((k) => linked.includes(k.node)), ...linked.filter((id) => !listed.some((k) => k.node === id)).map((node) => ({ node }))]
  const total = Number(raw.duration ?? current.duration)
  const problem = keyframesProblem(slots.length, keyframeTimes(slots, total), total)
  if (problem) throw new Error(problem)
  return out
}

export interface Context { model: string; linked: string[] }

function parseSettings(kind: Kind, raw: Args, current: Settings, ctx: Context): Settings {
  const valid: readonly string[] = kind === 'video' ? [...SETTING_KEYS.video, 'camera'] : SETTING_KEYS[kind]
  const unknown = Object.keys(raw).filter((k) => !valid.includes(k))
  if (unknown.length) throw new Error(`unknown ${kind} settings ${unknown.join(', ')}; valid keys: ${valid.join(', ') || 'none'}`)
  if (kind === 'style') return parseDirection(raw, current as Direction)
  if (kind === 'image' && raw.count !== undefined && !(Number.isInteger(raw.count) && raw.count >= 1 && raw.count <= 4)) throw new Error('image count must be 1-4')
  const parts = kind === 'video' ? videoParts(raw, current as VideoSettings, ctx) : {}
  const { camera, direction, ...rest } = { ...raw, ...parts }
  const emotion = raw.emotion && EMOTIONS.find((e) => e.toLowerCase() === String(raw.emotion).toLowerCase())
  const own = (current as { direction?: Direction }).direction
  return {
    ...current,
    ...rest,
    ...(raw.emotion && { emotion }),
    ...(camera !== undefined && kind === 'video' && { cameras: camera ? [String(camera)] : [] }),
    ...(direction !== undefined && { direction: direction === null ? undefined : parseDirection(direction, own, kind === 'video') }),
  }
}

export function nodeFields(args: Args, kind: Kind, current: Settings = defaultSettings(kind), ctx: Context = { model: '', linked: [] }): NodePatch {
  const data: NodePatch = {}
  if (args.name != null) data.name = String(args.name)
  if (args.prompt != null) data.prompt = String(args.prompt)
  if (args.text != null) data.text = String(args.text)
  if (args.model != null) data.model = String(args.model)
  if (args.settings && typeof args.settings === 'object') {
    data.settings = parseSettings(kind, args.settings, current, { ...ctx, model: data.model ?? ctx.model })
    data.aspect = undefined
  }
  return data
}
