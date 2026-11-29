import type { XYPosition } from '@xyflow/react'

import type { Kind } from '../generation/models'
import { t } from '../platform/i18n'
import { groupNodes } from './commands'
import { EDIT_WIDTH } from './layout'
import { editData, useReel, type NodePatch } from './store'

const GAP = 120
const WIDE = 622
const ROW = 420

export type StarterId = 'textToPicture' | 'pictureToClip' | 'storyToBoard' | 'pictureToMusic' | 'clipsToFilm' | 'documentToScript'

interface Step { kind: Kind | 'edit'; data?: () => NodePatch; width: number }

const STARTERS: Record<StarterId, Step[]> = {
  textToPicture: [{ kind: 'text', data: () => ({ text: t('starter.textToPicture.text') }), width: 350 }, { kind: 'image', width: WIDE }],
  pictureToClip: [{ kind: 'image', width: WIDE }, { kind: 'video', data: () => ({ prompt: t('starter.pictureToClip.prompt') }), width: WIDE }],
  storyToBoard: [{ kind: 'text', data: () => ({ text: t('starter.storyToBoard.text') }), width: 350 }, { kind: 'script', width: 350 }],
  pictureToMusic: [{ kind: 'image', width: WIDE }, { kind: 'audio', data: () => ({ model: '@music' }), width: 350 }],
  clipsToFilm: [{ kind: 'video', width: WIDE }, { kind: 'video', width: WIDE }, { kind: 'edit', width: EDIT_WIDTH }],
  documentToScript: [{ kind: 'text', width: 350 }, { kind: 'script', width: 350 }],
}

export const STARTER_IDS = Object.keys(STARTERS) as StarterId[]

export const starterKinds = (id: StarterId) => STARTERS[id].map((s) => s.kind)

export function buildStarter(id: StarterId, at: XYPosition): string[] {
  const steps = STARTERS[id]
  const sources = steps.slice(0, -1)
  const { addNode, link } = useReel.getState()
  const add = (step: Step, position: XYPosition) => addNode(step.kind === 'edit' ? 'video' : step.kind, position, step.kind === 'edit' ? editData() : step.data?.() ?? {})
  const ids = sources.map((step, i) => add(step, { x: at.x, y: at.y + i * ROW }))
  const target = add(steps[steps.length - 1], { x: at.x + Math.max(...sources.map((s) => s.width)) + GAP, y: at.y })
  for (const source of ids) link(source, target)
  ids.push(target)
  groupNodes(ids, t(`starter.${id}.title`))
  return ids
}
