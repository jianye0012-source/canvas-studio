import { chained } from '../../generation/ops'
import { defineChain } from '../../generation/chains'
import { groupNodes, size } from '../../canvas/commands'
import { settle } from '../../canvas/placement'
import { isKind, nodeById, upstream, useReel } from '../../canvas/store'
import { t } from '../../platform/i18n'
import erase from './erase/op'
import { boundsOf, keepLayers, unionOf } from './layerFilter'
import { layersGraph } from './layersGraph'
import { readPictures, uploadCrop, uploadMask } from './layerPixels'

/** Layer split: the model's layers (step 1), then the source with the kept layers erased as the background (step 2). */
const KIND = 'layers'
const GROW = 4
/** The mask closes gaps up to about 4.5% of the picture's long side. */
const CLOSE = 0.015
const ROW_GAP = 40

export interface SplitPlan { source: string; count: number; extra: string; base: string }

/** The split request: the user's text plus the boxed regions to take out as layers. */
export function splitPrompt(text: string, boxes: number[][]): string {
  if (!boxes.length) return text
  const region = boxes.map((b) => `<bbox>${b.join(' ')}</bbox>`).join(' and ')
  return `${text ? `${text} ` : ''}Split the objects within ${region} into separate editable transparent layers, and keep the background as the base layer.`
}

export const splitLayers = (plan: SplitPlan) => chained({ kind: KIND, steps: 2, data: plan })

/** The layers worth keeping, compared with the source at the layers' size. */
async function kept(plan: SplitPlan, files: string[]) {
  const { pictures } = await readPictures(files)
  const { w, h } = pictures[0]
  const { pictures: [source], natural: [full] } = await readPictures([plan.source], [w, h])
  const keep = keepLayers(pictures.map((p) => p.data), source.data)
  if (!keep.length) throw new Error(t('p2.layers.nothingKept'))
  return { layers: keep.map((i) => pictures[i]), w, h, full }
}

defineChain(KIND, {
  async step(_node, chain, index, done) {
    const plan = chain.data as SplitPlan
    if (index === 0) return layersGraph(plan.source, plan.count, plan.extra)
    const { layers, w, h, full } = await kept(plan, done[0])
    const mask = await uploadMask({ data: unionOf(layers.map((l) => l.data), w * h * 4), w, h }, full, GROW, Math.max(...full) * CLOSE)
    const inputs = { prompt: '', images: [plan.source], videos: [], audios: [], names: { image: [], video: [], audio: [] } }
    return erase.build({ type: 'erase', mask, traces: true }, inputs)
  },
  async finish(nodeId, chain, done) {
    const plan = chain.data as SplitPlan
    const { patch, addNode, link } = useReel.getState()
    try {
      const { layers, w, h, full } = await kept(plan, done[0])
      const parts = await Promise.all(layers.flatMap((l) => {
        const box = boundsOf(l.data, w, h)
        return box ? [uploadCrop(l, box, full[0] / w)] : []
      }))
      const bg = nodeById(nodeId)
      if (!bg) return
      const from = upstream(nodeId).find((n) => isKind(n, 'image'))
      patch(nodeId, { op: undefined, genKey: undefined, prompt: '', name: t('p2.layers.background', plan.base), outputs: [done[1][0]], current: 0 })
      let x = bg.position.x + size(bg)[0] + ROW_GAP
      const ids = parts.map((p, i) => {
        const id = addNode('image', { x, y: bg.position.y }, { outputs: [p.src], aspect: p.aspect, name: t('p2.layers.layer', plan.base, i + 1) })
        x += size(nodeById(id)!)[0] + ROW_GAP
        if (from) link(from.id, id)
        return id
      })
      const group = groupNodes([nodeId, ...ids], t('p2.layers.group', plan.base), undefined, 1)
      if (group) settle(group)
      const { nodes, edges, setGraph } = useReel.getState()
      setGraph(nodes.map((n) => (n.selected !== (n.id === group) ? { ...n, selected: n.id === group } : n)), edges)
    } catch (e) {
      patch(nodeId, { error: e instanceof Error ? e.message : String(e) })
    }
  },
})
