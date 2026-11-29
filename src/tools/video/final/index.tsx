import { derive } from '../../../canvas/derive'
import { currentOutput, isKind, upstream, useReel, type NodeOf, type ReelNode } from '../../../canvas/store'
import { run } from '../../../generation/jobs'
import { VIDEO_AREAS } from '../../../generation/size'
import { t } from '../../../platform/i18n'
import { videoDims } from '../../../platform/media'
import { attempt } from '../../../ui/Toast'
import type { ToolDef } from '../../ui/tools'

export const isDraft = (node: ReelNode): node is NodeOf<'video'> => isKind(node, 'video') && !node.data.op && node.data.settings.quality === 'fast'
  && node.data.settings.mode !== 'long' && node.data.settings.mode !== 'keyframes' && !!currentOutput(node)

/** A final cut is never smaller than its draft: a draft that already has the pixels of `resolution` keeps its own frame size. */
export function finalSize([w, h]: [number, number], resolution: string): [number, number] | undefined {
  return w * h >= VIDEO_AREAS[resolution] ? [w, h] : undefined
}

/** The final cut of a draft: a new node with its prompt, inputs and settings at standard quality, the draft linked as the clip to follow. */
export async function toFinal(draft: NodeOf<'video'>, resolution: string): Promise<string> {
  const [w, h] = await videoDims(currentOutput(draft)!)
  const { link } = useReel.getState()
  const s = draft.data.settings
  const id = derive(draft, 'video', {
    name: t('final.name', draft.data.name),
    prompt: draft.data.prompt.trim(),
    model: draft.data.model,
    settings: { ...s, quality: 'standard', resolution, size: finalSize([w, h], resolution), finalOf: draft.id, mode: 'reference', count: 1, ratio: s.ratio },
  }, false)
  for (const up of upstream(draft.id)) link(up.id, id)
  void run(id)
  return id
}

export default {
  entries: (['720p', '1080p'] as const).map((resolution, i) => ({
    bar: 'video' as const,
    slot: 'final',
    order: i,
    item: (c) => (isDraft(c.node) ? { label: t('final.at', resolution.toUpperCase()), act: () => attempt(toFinal(c.node as NodeOf<'video'>, resolution)) } : null),
  })),
} satisfies ToolDef
