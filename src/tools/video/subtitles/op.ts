import { boxesIn, delogoTask, type Box } from '../apiVideo'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { removeSubtitles: { type: 'removeSubtitles'; boxes?: Box[] } }
}

/** Where captions are looked for when none are marked: frames a quarter, half and three quarters in. */
const LOOK_AT = [0.25, 0.5, 0.75]

/** The union band of the caption boxes found: captions change but sit in one place. */
function band(boxes: Box[]): Box[] {
  if (!boxes.length) return []
  const x0 = Math.min(...boxes.map((b) => b[0]))
  const y0 = Math.min(...boxes.map((b) => b[1]))
  const x1 = Math.max(...boxes.map((b) => b[0] + b[2]))
  const y1 = Math.max(...boxes.map((b) => b[1] + b[3]))
  return [[x0, y0, x1 - x0, y1 - y0]]
}

/** Removes burnt-in captions: the vision model finds them (or the user marks them), ffmpeg paints the band out from its surroundings. */
export default {
  type: 'removeSubtitles',
  output: 'video',
  needs: 'video',
  async build(op, inputs) {
    const video = inputs.videos[0]
    const boxes = op.boxes?.length ? op.boxes : band((await Promise.all(LOOK_AT.map((at) => boxesIn(video, 'subtitle or caption text burnt into the picture', at).catch(() => [])))).flat())
    if (!boxes.length) throw new Error('no subtitles found: mark them with a box and run again')
    return delogoTask(video, boxes, 0.008)
  },
  agent: { name: 'remove_subtitles', params: () => ({ type: 'removeSubtitles' }) },
} satisfies OpDef<'removeSubtitles'>
