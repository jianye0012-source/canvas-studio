import { focusOn } from '../../canvas/focus'
import { currentOutput, upstream, type ReelNode } from '../../canvas/store'
import { plainText } from '../../generation/plainText'
import { useTool } from '../mode'

let pending: { clip: string; text: string } | null = null

// the handed-over instruction lasts while the modify tool it was opened with stays open
useTool.subscribe((s) => { if (pending && (s.node !== pending.clip || s.tool !== 'subjectModify')) pending = null })

/** The clip a video node would edit: its first connected video with an output that is not a motion control. */
export const clipToEdit = (node: ReelNode): ReelNode | undefined =>
  upstream(node.id).find((n) => n.type === 'video' && currentOutput(n) && n.data.op?.type !== 'motion')

/**
 * Editing a video means marking the area to change on the clip itself: focus the connected clip and open its modify tool there, with
 * the node's own instruction ready for the first mark.
 */
export function editRegion(node: ReelNode): boolean {
  const clip = clipToEdit(node)
  if (!clip) return false
  focusOn([clip.id])
  useTool.getState().open(clip.id, 'subjectModify')
  pending = { clip: clip.id, text: withoutMentions(plainText(node.data.prompt), upstream(node.id).map((n) => n.data.name)) }
  return true
}

/** The instruction without its @ mentions of connected nodes ("@剪辑 把窗外改成…"): the mark is the clip, the words are the change. */
export function withoutMentions(text: string, names: string[]): string {
  const sorted = [...names].filter(Boolean).sort((a, b) => b.length - a.length)
  return sorted.reduce((t, name) => t.split(`@${name}`).join(' '), text).replace(/ {2,}/g, ' ').trim()
}

/** The instruction handed over by `editRegion` for this clip's modify tool. */
export const handedInstruction = (clip: string): string => (pending?.clip === clip ? pending.text : '')
