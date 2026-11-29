import type { Built } from '../../generation/ops'
import { boxesIn, delogoTask } from './apiVideo'
import { findTarget } from './findTarget'
import type { SubjectMark } from './subjectVace'
import type { Box } from './videoOps'

const PAD = 0.04

/** The box of a mark: its box, or a square around its first point. */
const boxOf = (m: SubjectMark): Box | null => m.box ?? (m.points[0] ? [m.points[0][0] - PAD, m.points[0][1] - PAD, PAD * 2, PAD * 2] : null)

/** Removes marked objects by painting their area out from the surroundings, frame by frame. */
export async function removeGraph(video: string, marks: SubjectMark[], _text: string): Promise<Built> {
  const boxes = marks.map(boxOf).filter((b): b is Box => !!b)
  if (!boxes.length) throw new Error('mark the object to remove first')
  return delogoTask(video, boxes)
}

export async function removeTarget(video: string, target: string): Promise<Built> {
  const boxes = await findTarget(video, target).catch(() => boxesIn(video, target))
  return delogoTask(video, boxes)
}
