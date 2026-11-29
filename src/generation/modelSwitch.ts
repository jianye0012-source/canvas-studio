import { AUDIO_DURATIONS, cloneModel, likeOf, SFX_DURATIONS } from './models'
import { defaultSettings, type AudioSettings, type Settings } from './settings'
import { isKind, useReel, type ReelNode } from '../canvas/store'

const LENGTHS: Record<string, number[]> = { '@music': AUDIO_DURATIONS, '@sfx': SFX_DURATIONS }

function withDuration(s: AudioSettings, model: string): AudioSettings {
  const list = LENGTHS[likeOf(model)]
  return list ? { ...s, duration: list.reduce((a, b) => (Math.abs(b - s.duration) < Math.abs(a - s.duration) ? b : a)) } : s
}

/** A node's settings once it runs on `model`: an audio node takes that model's lengths, an image node the image defaults. */
function switched(node: ReelNode, model: string): Settings {
  if (isKind(node, 'audio')) return withDuration({ ...node.data.settings, duration: defaultSettings('audio').duration }, model)
  if (isKind(node, 'image')) return { ...node.data.settings, ...defaultSettings('image'), background: undefined, steps: undefined }
  return node.data.settings
}

export function switchModel(node: ReelNode, model: string) {
  if (model !== node.data.model) useReel.getState().patch(node.id, { model, settings: switched(node, model), ...(node.data.outputs.length ? {} : { aspect: undefined }) })
}

/** What a new audio node can start as, each on the model made for it. */
export const AUDIO_STARTS: [purpose: string, model: () => string][] = [
  ['speech', () => '@speech'],
  ['music', () => '@music'],
  ['sfx', () => '@sfx'],
  ['clone', () => cloneModel()],
]

export const startAs = (node: ReelNode, model: string) => {
  switchModel(node, model)
  const { nodes, edges, setGraph } = useReel.getState()
  setGraph(nodes.map((n) => (n.selected === (n.id === node.id) ? n : { ...n, selected: n.id === node.id })), edges)
}
