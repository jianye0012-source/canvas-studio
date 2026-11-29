import { analyse, RMS_STEP } from '../audio/audioSplit'
import type { ReelNode } from '../canvas/store'
import { mediaInfo } from '../platform/mediaInfo'
import { defineChain } from './chains'
import { alignFrames, FPS, joinGraph, OVERLAP, takeGraph } from './continuation'
import { chained, type Built } from './ops'

export const SINGLE_TAKE = 10
const MAX_TAKE = 10
const MIN_TAKE = 5
const LONGEST = 300

export interface TakePlan {
  prompt: string
  width: number
  height: number
  turbo: boolean
  first?: string
  refs: string[]
  song: string
  duration: number
  cuts: number[]
  model?: string
}

export function songCuts(rms: number[], step: number, duration: number): number[] {
  const total = Math.round(duration * FPS)
  const cuts = [0]
  const level = (t: number) => {
    const i = Math.round(t / step)
    const span = rms.slice(Math.max(0, i - 2), i + 3)
    return span.length ? span.reduce((a, b) => a + b, 0) / span.length : 0
  }
  for (;;) {
    const at = cuts[cuts.length - 1] / FPS
    const left = duration - at
    if (left <= MAX_TAKE) break
    const lo = left < MAX_TAKE + MIN_TAKE ? at + left / 2 - 2 : at + MIN_TAKE
    const hi = left < MAX_TAKE + MIN_TAKE ? at + left / 2 + 2 : at + MAX_TAKE
    let best = hi
    for (let t = hi; t >= lo; t -= step) if (level(t) < level(best)) best = t
    cuts.push(Math.round(best * FPS))
  }
  cuts.push(total)
  return cuts
}

export async function takePlan(base: Omit<TakePlan, 'cuts' | 'duration'>): Promise<TakePlan> {
  const info = await mediaInfo(base.song)
  const duration = Math.min(LONGEST, info.duration)
  const { rms } = await analyse(base.song)
  return { ...base, duration, cuts: songCuts(rms, RMS_STEP, duration) }
}

const KIND = 'longTake'

export const longTake = (plan: TakePlan): Built => chained({ kind: KIND, steps: plan.cuts.length, data: plan })

export function takeStep(plan: TakePlan, i: number, done: string[][]): Promise<Built> | Built {
  const segments = plan.cuts.length - 1
  const content = (k: number) => plan.cuts[k + 1] - plan.cuts[k]
  const base = { prompt: plan.prompt, width: plan.width, height: plan.height, turbo: plan.turbo }
  const opening = plan.first ? { ...base, prompt: base.prompt.replace(/<Picture \d+>/g, 'the person of the first frame') } : base
  if (i === 0) return takeGraph({ ...opening, first: plan.first, refs: plan.refs, frames: alignFrames(content(0)), audio: { src: plan.song, start: 0 }, model: plan.model })
  if (i < segments) {
    const used = i === 1 ? content(0) : OVERLAP + content(i - 1)
    return takeGraph({
      ...base,
      refs: plan.refs,
      frames: alignFrames(OVERLAP + content(i)),
      tail: { video: done[i - 1][0], from: used - OVERLAP, sound: false },
      audio: { src: plan.song, start: (plan.cuts[i] - OVERLAP) / FPS },
      model: plan.model,
    })
  }
  const parts = done.map((files, k) => ({ file: files[0], skip: k ? OVERLAP : 0, frames: content(k) }))
  return joinGraph(parts, plan.width, plan.height, { src: plan.song, duration: plan.duration })
}

defineChain(KIND, { step: async (_node: ReelNode, chain, index, done) => takeStep(chain.data as TakePlan, index, done) })
