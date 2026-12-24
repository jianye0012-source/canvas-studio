import { currentOutput, upstream, type ReelNode } from '../canvas/store'
import { t } from '../platform/i18n'
import { imageDims } from '../platform/media'
import { mediaInfo } from '../platform/mediaInfo'
import { defineChain } from './chains'
import { FPS, joinGraph, OVERLAP, takeGraph } from './continuation'
import { chained, type Built } from './ops'
import { videoSize } from './size'

export interface Keyframe { node: string; at?: number; prompt?: string }

export interface KeyframeSlot { node: string; name: string; src: string; at?: number; prompt: string }

export const KEYFRAMES_MIN = 2
export const KEYFRAMES_MAX = 8
export const KEYFRAME_TOTAL = { min: 2, max: 60 }
const GAP_MIN = 1
export const GAP_MAX = 14
const TAIL_MIN = 12

export function keyframeSlots(node: ReelNode): KeyframeSlot[] {
  const images = upstream(node.id).filter((n) => n.type === 'image' && currentOutput(n))
  const saved = (node.type === 'video' && node.data.settings.keyframes) || []
  const order = [...saved.filter((k) => images.some((n) => n.id === k.node)), ...images.filter((n) => !saved.some((k) => k.node === n.id)).map((n) => ({ node: n.id }))]
  return order.map((k: Keyframe) => {
    const n = images.find((i) => i.id === k.node)!
    return { node: n.id, name: n.data.name, src: currentOutput(n)!, at: k.at, prompt: k.prompt ?? '' }
  })
}

export function keyframeTimes(slots: { at?: number }[], total: number): number[] {
  const known = slots.map((s, i) => (i === 0 ? 0 : s.at ?? (i === slots.length - 1 ? total : undefined)))
  return known.map((v, i) => {
    if (v !== undefined) return v
    let prev = i - 1
    while (known[prev] === undefined) prev--
    const next = known.findIndex((x, j) => j > i && x !== undefined)
    return known[prev]! + ((known[next]! - known[prev]!) * (i - prev)) / (next - prev)
  })
}

interface Spans { at: number[]; lengths: number[]; keep: number[]; frames: number; tail: boolean }

/** Each take runs from one keyframe to the next (first and last frame); a tail after the last keyframe carries on from it. */
export function keyframeSpans(times: number[], total: number): Spans {
  const at = times.map((t) => Math.round(t * FPS))
  const lengths: number[] = []
  for (let i = 1; i < at.length; i++) lengths.push(Math.max(1, at[i] - at[i - 1]))
  const keep = [...lengths]
  const rest = Math.round(total * FPS) - at[at.length - 1]
  const tail = rest >= TAIL_MIN
  if (tail) {
    lengths.push(rest)
    keep.push(rest)
  }
  return { at, lengths, keep, frames: keep.reduce((a, b) => a + b, 0), tail }
}

const sec = (v: number) => String(Math.round(v * 10) / 10)

export function keyframesProblem(count: number, times: number[], total: number): string | null {
  if (count < KEYFRAMES_MIN || count > KEYFRAMES_MAX) return t('kf.count', KEYFRAMES_MIN, KEYFRAMES_MAX)
  if (!(total >= KEYFRAME_TOTAL.min && total <= KEYFRAME_TOTAL.max)) return t('kf.totalRange', KEYFRAME_TOTAL.min, KEYFRAME_TOTAL.max)
  for (let i = 1; i < times.length; i++) {
    const gap = times[i] - times[i - 1]
    if (!(gap >= GAP_MIN && gap <= GAP_MAX)) return t('kf.gap', i, i + 1, sec(gap), GAP_MIN, GAP_MAX)
  }
  const tail = total - times[times.length - 1]
  if (tail < -0.05) return t('kf.pastEnd', times.length, sec(total))
  return tail > GAP_MAX ? t('kf.tail', sec(tail), GAP_MAX) : null
}

export function parseKeyframes(raw: unknown, linked: string[]): Keyframe[] | undefined {
  if (raw === null || (Array.isArray(raw) && !raw.length)) return undefined
  if (!Array.isArray(raw)) throw new Error('keyframes must be a list of {node, at?, prompt?} in playing order; null or [] resets it')
  return raw.map((k, i) => {
    if (!k || typeof k !== 'object' || typeof k.node !== 'string') throw new Error(`keyframe ${i + 1} needs node: the id of a linked image node`)
    if (!linked.includes(k.node)) throw new Error(`keyframe ${i + 1}: ${k.node} is not an image node linked into this video; connect it first (linked: ${linked.join(', ') || 'none'})`)
    if (k.at !== undefined && k.at !== null && !Number.isFinite(Number(k.at))) throw new Error(`keyframe ${i + 1}: at must be seconds from the start`)
    if (k.prompt !== undefined && typeof k.prompt !== 'string') throw new Error(`keyframe ${i + 1}: prompt must be text`)
    if (i === 0 && k.at !== undefined && k.at !== null && Number(k.at) !== 0) throw new Error('the first keyframe opens the video; its at is 0')
    return { node: k.node, ...(k.at !== undefined && k.at !== null && { at: Number(k.at) }), ...(k.prompt && { prompt: k.prompt }) }
  })
}

interface KeyframePlan { width: number; height: number; turbo: boolean; frames: string[]; prompts: string[]; spans: Spans; model?: string; sound?: { src: string; duration: number } }

const KIND = 'keyframes'

const LAND = 'The video ends exactly on the last frame picture.'

/**
 * The connected recording, if it is one: it becomes the soundtrack of the joined video. It is never fed to the video
 * model, so the takes keep their own sound and do not follow it.
 */
async function soundtrackOf(audio?: string) {
  if (!audio) return undefined
  const info = await mediaInfo(audio).catch(() => null)
  return info && info.duration > 0 ? { src: audio, duration: info.duration } : undefined
}

export async function keyframeTakes(slots: KeyframeSlot[], total: number, main: string, resolve: (text: string) => string, resolution: string, turbo: boolean, model?: string, audio?: string): Promise<Built> {
  const times = keyframeTimes(slots, total)
  const problem = keyframesProblem(slots.length, times, total)
  if (problem) throw new Error(problem)
  const [w, h] = await imageDims(slots[0].src)
  const [width, height] = videoSize(w / h, resolution)
  const spans = keyframeSpans(times, total)
  const prompts = spans.lengths.map((_, i) => [main, resolve(slots[i].prompt)].map((s) => s.trim()).filter(Boolean).join('\n'))
  const sound = await soundtrackOf(audio)
  const plan: KeyframePlan = { width, height, turbo, frames: slots.map((s) => s.src), prompts, spans, model, sound }
  return chained({ kind: KIND, steps: spans.lengths.length + 1, data: plan })
}

export function keyframeStep(plan: KeyframePlan, i: number, done: string[][]): Promise<Built> | Built {
  const { spans, frames, sound } = plan
  if (i === spans.lengths.length) {
    return joinGraph(done.map((files, k) => ({ file: files[0], skip: k ? OVERLAP : 0, frames: spans.keep[k] })), plan.width, plan.height, sound)
  }
  const last = frames[i + 1]
  return takeGraph({
    prompt: [plan.prompts[i], last ? LAND : ''].filter(Boolean).join('\n'),
    width: plan.width,
    height: plan.height,
    turbo: plan.turbo,
    frames: spans.lengths[i],
    first: frames[i],
    ...(last ? { last } : {}),
    model: plan.model,
  })
}

defineChain(KIND, { step: async (_node: ReelNode, chain, index, done) => keyframeStep(chain.data as KeyframePlan, index, done) })
