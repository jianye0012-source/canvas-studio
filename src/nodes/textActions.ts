import { groupNodes } from '../canvas/commands'
import { derive, linkUpstream } from '../canvas/derive'
import { currentOutput, nodeById, upstream, useReel } from '../canvas/store'
import { run } from '../generation/jobs'
import { t } from '../platform/i18n'
import type { Picked } from '../ui/files'

export function textToVideo(id: string) {
  const node = nodeById(id)
  if (!node) return
  groupNodes([id, derive(node, 'video', { prompt: t('sp.textToVideoPrompt') }, false)], t('text.toVideo'))
}

export function textToMusic(id: string) {
  const node = nodeById(id)
  if (!node) return
  useReel.getState().patch(id, { text: t('sp.textToMusicPrompt') })
  groupNodes([id, derive(node, 'audio', { model: '@music' }, false)], t('text.toMusic'))
}

/** Describes the images already linked to the text node; false when none is linked, so the caller asks for files. */
export function describeLinked(id: string): boolean {
  if (!upstream(id).some((n) => n.type === 'image' && currentOutput(n))) return false
  useReel.getState().patch(id, { prompt: t('text.describePrompt') })
  void run(id)
  return true
}

export function describeImages(id: string, picked: Picked[]) {
  const node = nodeById(id)
  if (!node || !linkUpstream(node, picked)) return
  useReel.getState().patch(id, { prompt: t('text.describePrompt') })
  groupNodes([...upstream(id).map((n) => n.id), id], t('text.describe'))
}
