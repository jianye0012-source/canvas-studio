import { detectBoxes } from '../../../platform/vision'
import { mediaInfo } from '../../../platform/mediaInfo'
import { editBase } from '../../../generation/base'
import { maskedEdit } from '../../../generation/ops'
import { fillPrompt, toolPrompt } from '../../../generation/toolPrompts'
import { grabFrameAt, maskBits, scopeOf, uploadHole } from '../clipEdit/derive'
import { imageDims } from '../../../platform/media'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps {
    firstFrame: {
      type: 'firstFrame'
      /** The edit instruction, as the user wrote it. */
      text: string
      /** The marks and the parts found for them when the frame was edited: a change makes the edited frame out of date. */
      marks?: string
      /** The reference frame's index in the clip, and its picture once taken. */
      at: number
      frame?: string
      /** The marked parts on the frame (white on transparent): the edit stays inside them. */
      mask?: string
      /** A part named in English (from the agent), found on the frame like a mask, on the object at `point` when one is given. */
      target?: string
      point?: [number, number]
    }
  }
}

/** A point given as [x, y] fractions of the frame. */
export const pointOf = (v: unknown): [number, number] | undefined =>
  (Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && n >= 0 && n <= 1) ? [v[0], v[1]] : undefined)

/** What the image editor is told for the reference frame: {0} is the instruction, unchanged. */
export const FIRST_FRAME_PROMPT = '{0}'

/** The area of a named part on a frame, as mask bits. */
async function partBits(frame: string, noun: string, w: number, h: number, point?: [number, number]) {
  const box = point && await scopeOf(frame, point, [w, h])
  const found = await detectBoxes(frame, noun, w, h)
  const inScope = box ? found.filter(([x0, y0, x1, y1]) => (x0 + x1) / 2 >= box[0] * w && (x0 + x1) / 2 <= (box[0] + box[2]) * w && (y0 + y1) / 2 >= box[1] * h && (y0 + y1) / 2 <= (box[1] + box[3]) * h) : found
  const bits = new Uint8Array(w * h)
  for (const [x0, y0, x1, y1] of inScope.length ? inScope : found) for (let y = y0; y < y1; y++) bits.fill(1, y * w + x0, y * w + x1)
  if (!bits.some(Boolean)) throw new Error(`could not find ${noun} on the frame`)
  return bits
}

/** The marked area as the image edit reads its mask: a hole in an opaque picture. */
async function holeOf(frame: string, op: { mask?: string; target?: string; point?: [number, number] }): Promise<string | undefined> {
  if (!op.mask && !op.target) return undefined
  const [w, h] = await imageDims(frame)
  return uploadHole(op.mask ? await maskBits(op.mask, w, h) : await partBits(frame, op.target!, w, h, op.point), w, h, 'edit-hole.png')
}

/**
 * Step one of a video edit: the reference frame (the first one unless another was picked) edited as a picture, on Qwen Image Edit or the
 * user's "edit" workflow. With marked parts the edit is pasted back through them; without, the whole frame is edited and the area the
 * edit changed is found afterwards.
 */
export default {
  type: 'firstFrame',
  output: 'image',
  needs: 'video',
  missing: (op, inputs) => (!inputs.videos.length ? 'media' : op.text.trim() ? null : 'prompt'),
  async build(op, inputs) {
    const video = inputs.videos[0]
    const frame = op.frame ?? await grabFrameAt(video, op.at, (await mediaInfo(video)).fps)
    const mask = await holeOf(frame, op)
    const prompt = fillPrompt(toolPrompt('firstFrame', FIRST_FRAME_PROMPT), { 0: op.text.trim() })
    return mask ? maskedEdit(frame, mask, [], 1, prompt, 'firstFrame') : editBase({ image: frame, prompt, tool: 'firstFrame' })
  },
  agent: {
    name: 'edit_video_frame',
    params: (p) => ({
      type: 'firstFrame', text: String(p.instruction ?? ''), at: Math.max(0, Math.round(Number(p.frame) || 0)), ...(p.target ? { target: String(p.target) } : {}),
      ...(pointOf(p.point) ? { point: pointOf(p.point) } : {}),
    }),
  },
} satisfies OpDef<'firstFrame'>
