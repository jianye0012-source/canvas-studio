import { groupNodes } from '../canvas/commands'
import { derive, deriveOp, linkUpstream, label } from '../canvas/derive'
import { t } from '../platform/i18n'
import { sizeFor } from '../canvas/layout'
import { loadImage } from '../platform/media'
import { AUTO_RATIO } from './models'
import { defaultSettings } from './settings'
import { nodeById, upstream, useReel, withData, type ReelNode } from '../canvas/store'
import type { Picked } from '../ui/files'

function wrap(ids: string[], label: string) {
  const { nodes } = useReel.getState()
  if (ids.some((id) => nodes.find((n) => n.id === id)?.parentId)) return
  groupNodes(ids, t('preset.group', label))
}

async function placeImage(node: ReelNode, picked: Picked): Promise<ReelNode> {
  const img = await loadImage(picked.url)
  const aspect = img.naturalWidth / img.naturalHeight
  const [width, height] = sizeFor(aspect)
  const { nodes, edges, setGraph } = useReel.getState()
  setGraph(nodes.map((n) => (n.id === node.id ? withData({ ...n, measured: { width, height } }, { outputs: [picked.url], current: 0, aspect, name: picked.name }) : n)), edges)
  return nodeById(node.id)!
}

export async function imageToImage(node: ReelNode, picked: Picked) {
  derive(await placeImage(node, picked), 'image', { name: t('try.imageToImage') }, false)
}

export async function upscaleImage(node: ReelNode, picked: Picked) {
  const source = await placeImage(node, picked)
  const id = deriveOp(source, { type: 'upscale', factor: 2 }, label('tools.upscale'), 'image', false)
  wrap([node.id, id], t('try.upscaleImage'))
}

export function framesToVideo(node: ReelNode, picked: Picked[], count: 1 | 2) {
  const before = new Set(upstream(node.id).map((n) => n.id))
  if (!linkUpstream(node, picked.slice(0, count))) return
  const frames = upstream(node.id).filter((n) => !before.has(n.id))
  const { patch } = useReel.getState()
  frames.forEach((f, i) => patch(f.id, { name: t(i ? 'preset.lastFrame' : 'preset.firstFrame') }))
  const live = nodeById(node.id)!
  patch(node.id, { prompt: t(count === 1 ? 'preset.firstFramePrompt' : 'preset.framesPrompt'), settings: { ...live.data.settings, mode: frames.length === 1 ? 'image' : 'frames', ratio: AUTO_RATIO } })
  wrap([...frames.map((f) => f.id), node.id], t(count === 1 ? 'try.firstFrame' : 'try.firstLastFrame'))
}

export function audioToVideo(node: ReelNode, picked: Picked) {
  useReel.getState().patch(node.id, { outputs: [picked.url], current: 0, name: picked.name })
  const id = derive(nodeById(node.id)!, 'video', { prompt: t('preset.audioPrompt'), settings: { ...defaultSettings('video'), mode: 'reference' } }, false)
  wrap([node.id, id], t('try.audioToVideo'))
}
