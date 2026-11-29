import { videoDims } from '../../platform/media'
import { mediaTask, type Built } from '../../generation/ops'
import type { Op } from '../ops'
import { snap } from '../../platform/snap'
import { fillPrompt, toolPrompt } from '../../generation/toolPrompts'
import { spliceChain, type Piece } from './apiVideo'

const side = (v: number) => {
  const r = Math.max(16, Math.round(v))
  return r % 2 ? r - 1 : r
}

/** The pixels a crop box (fractions of the frame) cuts from a `w`×`h` video: even sides for the codec, moved rather than shrunk to stay inside the frame. */
export function cropRect(box: { x: number; y: number; w: number; h: number }, w: number, h: number): { x: number; y: number; w: number; h: number } {
  const [cw, ch] = [Math.min(side(box.w * w), w - (w % 2)), Math.min(side(box.h * h), h - (h % 2))]
  const at = (v: number, room: number) => Math.min(room - (room % 2), snap(v, 2, 0))
  return { x: at(box.x * w, w - cw), y: at(box.y * h, h - ch), w: cw, h: ch }
}

export const EXTEND_MIN = 4

/** Whether an instruction is about the sound; a reshoot keeps the source's sound unless it is. */
export const aboutSound = (text: string) => /声|音|说|讲|唱|台词|对白|喊|叫|哭|笑声|\b(?:sound|audio|voice|music|says?|said|speak\w*|sing\w*|sung|shout\w*|dialog\w*|talk\w*|whisper\w*)\b/i.test(text)

const CONTINUE = 'Continue this shot seamlessly from the first frame, keeping the same characters, setting, lighting, style and camera language.'

/** Continues the video from its frame at `until` (its end by default); joined, the new part follows the source from there. */
export async function extendGraph(video: string, op: Extract<Op, { type: 'extend' }>, extra: string): Promise<Built> {
  const [, , length] = await videoDims(video)
  const until = op.until && op.until < length - 0.05 ? op.until : 0
  const prompt = [CONTINUE, extra].filter(Boolean).join('\n')
  const clip = { from: until || ('last' as const), prompt, seconds: op.seconds }
  return spliceChain(video, [clip], op.join ? [[0, until || length], { clip: 0, seconds: op.seconds }] : null)
}

/** How a reshoot is told what to do: it keeps the shot and changes what the instruction says. */
export const RESHOOT_PROMPT = 'A re-shoot of this shot: the same place, people, framing, lighting and background people, with the same timing, but {0}'
const RESHOOT_FREE = 'A new take of this shot that starts and ends on the given frames. {0}'

/**
 * Each segment is filmed again from its first frame towards its last one (first and last frame), and cut back into the source.
 * The result keeps the source's sound unless the instruction is about the sound.
 */
export async function reshootGraph(video: string, op: Extract<Op, { type: 'reshoot' }>, extra: string): Promise<Built> {
  const [, , length] = await videoDims(video)
  const prompt = fillPrompt(op.free ? RESHOOT_FREE : toolPrompt('reshoot', RESHOOT_PROMPT), { 0: extra || CONTINUE })
  const segments = [...op.segments].sort((a, b) => a.start - b.start)
  const pieces: Piece[] = []
  let at = 0
  segments.forEach((s, i) => {
    if (s.start > at + 0.05) pieces.push([at, s.start - at])
    pieces.push({ clip: i, seconds: s.end - s.start, skip: 0 })
    at = s.end
  })
  if (at < length - 0.05) pieces.push([at, 0])
  const clips = segments.map((s) => ({ from: s.start, last: Math.min(s.end, length - 0.05), prompt, seconds: s.end - s.start }))
  return spliceChain(video, clips, pieces, !aboutSound(extra))
}

export function cropVideoGraph(video: string, op: Extract<Op, { type: 'cropVideo' }>): Built {
  return mediaTask('video.crop', { src: video, x: op.x, y: op.y, w: op.w, h: op.h })
}
