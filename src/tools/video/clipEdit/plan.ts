import { defineChain } from '../../../generation/chains'
import type { ReelNode } from '../../../canvas/store'
import type { Box } from '../videoOps'
import { editedClip } from '../apiVideo'
import { withPost } from '../../../generation/ops'

export type Engine = 'vace' | 'h3'
export type ClipMode = 'part' | 'area' | 'whole'
type Pt = [number, number]

/** A clicked part: `noun` names it inside `scope`, the box of the object clicked; `look` is what it becomes, in English. */
export interface PartMark { points: Pt[]; box?: Box; noun?: string; scope?: Box; text: string; look?: string }

/** A run of the clip the model makes; one run for the whole clip on cloud models. */
export interface Window { from: number; n: number; grid: number; edited?: number; guide?: { step: number; side: 'start' | 'end'; count: number } }

/** Everything the steps of one clip edit need; kept on the job so it resumes after a reload. */
export interface ClipPlan {
  video: string
  /** The edited reference frame. */
  edited: string
  /** The reference frame's index in the clip. */
  at: number
  mode: ClipMode
  engine: Engine | 'custom'
  size: [number, number]
  work: [number, number]
  fps: number
  frames: number
  audio: boolean
  prompt: string
  parts?: PartMark[]
  /** The changed area on the reference frame (white on transparent); with a still camera only it is pasted back onto the source. */
  region?: string
  footprint?: string
  front?: string[]
  masked: boolean
  windows: Window[]
  seed: number
}

export function windowsOf(n: number, at: number, _engine: Engine | 'custom'): Window[] {
  return [{ from: 0, n, grid: n, edited: at }]
}

export const stepsOf = (_plan: ClipPlan) => 1

export const KIND = 'clipEdit'

/**
 * The clip filmed again from its edited reference frame by the video model; for a marked area on a still shot, only that area is
 * pasted back onto the source, so the rest of the picture stays as it was.
 */
defineChain(KIND, {
  async step(_node: ReelNode, chain) {
    const plan = chain.data as ClipPlan
    const built = await editedClip(plan.video, plan.edited, plan.prompt)
    return plan.masked && plan.region ? withPost(built, { videoComposite: { base: plan.video, mask: plan.footprint ?? plan.region, feather: 12 } }) : built
  },
})
