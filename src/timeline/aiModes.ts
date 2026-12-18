import { t } from '../platform/i18n'
import { defaultVideoResolution } from '../generation/defaults'
import { cappedSize, largestOf, ratioSize } from './outSize'
import { currentOutput, upstream, type EditNode, type ReelNode } from '../canvas/store'
import { AUTO_RATIO } from '../generation/models'

export type AiMode = 'free' | 'trailer' | 'cutdown' | 'interview' | 'musicCut' | 'voiceover'
export interface AiEditParams { mode: AiMode; ratio: string; duration: number; resolution: string; fit?: 'cover' | 'contain' }
export interface AgentEditing { startedAt: number; chat: string; message?: string }

interface Slot { key: string; kind: ReelNode['type']; min: number; max: number }

export const AI_MODES: { id: AiMode; skill: string | null; slots: Slot[] }[] = [
  { id: 'free', skill: null, slots: [{ key: 'video', kind: 'video', min: 1, max: 30 }] },
  { id: 'trailer', skill: null, slots: [{ key: 'video', kind: 'video', min: 3, max: 30 }, { key: 'music', kind: 'audio', min: 0, max: 1 }] },
  { id: 'cutdown', skill: null, slots: [{ key: 'video', kind: 'video', min: 1, max: 30 }] },
  { id: 'interview', skill: null, slots: [{ key: 'video', kind: 'video', min: 1, max: 30 }] },
  { id: 'musicCut', skill: 'builtin:beat-sync-montage', slots: [{ key: 'video', kind: 'video', min: 3, max: 30 }, { key: 'music', kind: 'audio', min: 0, max: 1 }] },
  { id: 'voiceover', skill: 'builtin:explainer-video', slots: [{ key: 'script', kind: 'text', min: 1, max: 10 }, { key: 'narration', kind: 'audio', min: 0, max: 1 }] },
]

export const AI_RATIOS = [AUTO_RATIO, '21:9', '16:9', '9:16', '1:1', '4:3', '3:4']
export const AI_RESOLUTIONS = ['480P', '720P', '1080P']
export const MAX_DURATION = 300
const DEFAULTS: Omit<AiEditParams, 'resolution'> = { mode: 'free', ratio: AUTO_RATIO, duration: 30 }
export const PRESET_PARAMS: Partial<Record<AiMode, Partial<AiEditParams>>> = { trailer: { duration: 30 }, cutdown: { duration: 15 }, interview: { duration: 0 } }
const STALE_MS = 3600_000

export const paramsOf = (node: EditNode): AiEditParams => ({ ...DEFAULTS, resolution: defaultVideoResolution().toUpperCase(), ...node.data.aiEdit })
export const modeOf = (id: AiMode) => AI_MODES.find((m) => m.id === id) ?? AI_MODES[0]
export const agentBusy = (node: EditNode) => !!node.data.agentEditing && Date.now() - node.data.agentEditing.startedAt < STALE_MS
/** The size the cut will really have: the chosen resolution, capped by the largest connected clip (its shape wins over the ratio). */
/** The real size of the cut: the chosen aspect at the chosen resolution, its short side never above the clips'. */
export const cutSize = (p: AiEditParams, sources: [number, number][]): [number, number] | null => {
  const largest = largestOf(sources)
  return largest && (ratioSize(p.ratio, largest, parseInt(p.resolution)) ?? cappedSize(largest, parseInt(p.resolution)))
}

export const ratioLabel = (ratio: string) => (ratio === AUTO_RATIO ? t('gen.ratioAuto') : ratio)

export const summary = (p: AiEditParams, size: [number, number] | null = null) =>
  [ratioLabel(p.ratio), size ? size.join('×') : p.resolution, p.duration ? `${p.duration}s` : t('aiEdit.auto')].join(' · ')

const ready = (n: ReelNode) => (n.type === 'text' ? !!n.data.text.trim() : !!currentOutput(n))

export function inputsBySlot(node: ReelNode, mode: AiMode) {
  const inputs = upstream(node.id).filter(ready)
  return modeOf(mode).slots.map((slot) => ({ slot, nodes: inputs.filter((n) => n.type === slot.kind) }))
}

export function slotIssue(node: ReelNode, mode: AiMode): string {
  for (const { slot, nodes } of inputsBySlot(node, mode)) {
    const label = t(`aiEdit.slot.${slot.key}`)
    if (nodes.length < slot.min) return t('aiEdit.missing', label, slot.min)
    if (nodes.length > slot.max) return t('aiEdit.tooMany', label, slot.max)
  }
  return ''
}
