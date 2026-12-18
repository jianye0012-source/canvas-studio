import type { XYPosition } from '@xyflow/react'

import { groupNodes } from '../canvas/commands'
import { t } from '../platform/i18n'
import { BASE, sizeFor } from '../canvas/layout'
import { loadVoices, slotUrl, stateOf, subjectLink, useVoices, voiceTone, type Slot, type Subject } from './library'
import { cloneModel } from '../generation/models'
import { defaultSettings } from '../generation/settings'
import { freeSpot } from '../canvas/placement'
import { useReel } from '../canvas/store'

const GAP = 40
const SHEET_RATIO = 16 / 9
const AVATAR_RATIO = 3 / 4
const AUDIO_HEIGHT = 148
const TOP: Slot[] = ['avatar', 'fullBody', 'expression']

export async function placeCharacter(s: Subject, center: XYPosition, target?: string, state = s.defaultState ?? null, pending: Slot[] = []): Promise<string[]> {
  const look = stateOf(s, state)
  if (look.voice && !useVoices.getState().voices.some((v) => v.id === look.voice)) await loadVoices()
  const { addNode, link } = useReel.getState()
  const shown = (slot: Slot) => !!slotUrl(look, slot) || pending.includes(slot)
  const node = (slot: Slot) => ({
    outputs: [slotUrl(look, slot)].filter((x): x is string => !!x),
    name: t('p2.slotName', s.name, t(`p2.slot.${slot}`)),
    prompt: s.description,
    subject: subjectLink(s, state, slot),
  })
  const top = TOP.filter(shown)
  const [sw, sh] = sizeFor(SHEET_RATIO)
  const clone = useVoices.getState().voices.find((v) => v.id === look.voice)
  const width = Math.max(top.length * (BASE + GAP) - GAP, shown('turnaround') ? sw : 0)
  const at = freeSpot({ x: center.x - width / 2, y: center.y - BASE / 2 }, width, BASE * 2 + AUDIO_HEIGHT)
  const ids = top.map((slot, i) => addNode('image', { x: at.x + i * (BASE + GAP), y: at.y }, { ...node(slot), ...(slot === 'avatar' && { aspect: AVATAR_RATIO }) }))
  let y = at.y + BASE + GAP
  if (shown('turnaround')) {
    ids.push(addNode('image', { x: at.x, y }, { ...node('turnaround'), aspect: SHEET_RATIO }))
    y += sh + GAP
  }
  if (clone) {
    ids.push(addNode('audio', { x: at.x, y }, {
      outputs: [clone.audio],
      model: cloneModel(),
      name: t('p2.slotName', s.name, t('p2.slot.voice')),
      settings: { ...defaultSettings('audio'), voiceRef: clone.audio, ...voiceTone(look.voiceStyle, true) },
      subject: subjectLink(s, state, 'voice'),
    }))
  }
  if (target) link(ids[top.indexOf('fullBody')] ?? ids[0], target)
  groupNodes(ids, s.name)
  return ids
}
