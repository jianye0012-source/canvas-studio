import { boxesIn } from './apiVideo'
import type { Box } from './videoOps'

const SPOT = 'left|right|top|upper|bottom|lower|middle|center|centre|central|largest|biggest|smallest'
const PLACE = new RegExp(String.raw`\b(?:(?:on|at|to|in|from)\s+)?(?:the\s+)?(?:far\s+)?(?:${SPOT})(?:most|-hand)?` +
  String.raw`(?:\s+(?:side|one|corner|part|half))?(?:\s+of\s+the\s+(?:frame|image|video|screen|shot|picture))?\b`, 'gi')

const SPOTS: [RegExp, (b: Box) => number][] = [
  [/\bleft/i, ([x, , w]) => x + w / 2],
  [/\bright/i, ([x, , w]) => -(x + w / 2)],
  [/\b(?:top|upper)/i, ([, y, , h]) => y + h / 2],
  [/\b(?:bottom|lower)/i, ([, y, , h]) => -(y + h / 2)],
  [/\b(?:middle|center|centre|central)\b/i, ([x, y, w, h]) => Math.hypot(x + w / 2 - 0.5, y + h / 2 - 0.5)],
  [/\b(?:largest|biggest)\b/i, ([, , w, h]) => -w * h],
  [/\bsmallest\b/i, ([, , w, h]) => w * h],
]

function nounOf(target: string): string {
  const noun = target.replace(PLACE, ' ').replace(/^\s*(?:please\s+)?(?:remove|erase|delete)\s+/i, '').replace(/[.!]+\s*$/, '').replace(/\s+/g, ' ').trim().replace(/^(?:the|a|an)\s+/i, '')
  return noun || target.trim()
}

function pick(target: string, boxes: Box[]): Box[] {
  const spots = SPOTS.filter(([re]) => re.test(target.match(PLACE)?.join(' ') ?? ''))
  if (!spots.length) return boxes
  const score = (b: Box) => spots.reduce((a, [, f]) => a + f(b), 0)
  return [boxes.reduce((best, b) => (score(b) < score(best) ? b : best))]
}

/** The boxes of the named thing on the first frame, found by the vision model; a place word picks one of them. */
export async function findTarget(video: string, target: string): Promise<Box[]> {
  const boxes = await boxesIn(video, nounOf(target), 0)
  if (!boxes.length) throw new Error(`could not find ${target} in the first frame`)
  return pick(target, boxes.filter(([, , w, h]) => w * h > 0.0005))
}
