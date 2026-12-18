import { groupNodes } from '../canvas/commands'
import { assetGroups } from './entityRefs'
import { shortId } from '../platform/id'
import { t } from '../platform/i18n'
import { run } from '../generation/jobs'
import { sizeFor } from '../canvas/layout'
import type { SubjectLink } from '../library/library'
import { ratioOf } from '../generation/models'
import { assetNode, assetPrompt, assetRef, groupLabel, type Asset, type AssetKind } from './script'
import { assetSettings, assetSetup, type AssetSetup } from './assetSetup'
import { whenIdle } from './scriptBatch'
import { currentOutput, nodeById, useReel, withData, type NodeOf } from '../canvas/store'

export interface AssetJob { kind: AssetKind; asset: Asset; prompt: string }

const GROUP_GAP = 200
const UPSTREAM_GAP = 80
const ROW_GAP = 40
const GROUP_PAD = 40
const GROUP_TOP = 80

export function unbindAsset(scriptId: string, assetId: string) {
  const n = assetNode(scriptId, assetId)
  if (!n) return
  const { nodes, edges, setGraph } = useReel.getState()
  const linked = (e: (typeof edges)[number]) => (e.source === scriptId && e.target === n.id) || (e.source === n.id && e.target === scriptId)
  setGraph(nodes.map((x) => (x.id === n.id ? withData(x, { scriptRef: undefined }) : x)), edges.filter((e) => !linked(e)))
}

export function bindAsset(scriptId: string, assetId: string, nodeId: string) {
  if (assetNode(scriptId, assetId)?.id === nodeId) return
  unbindAsset(scriptId, assetId)
  const { patch, link } = useReel.getState()
  patch(nodeId, { scriptRef: assetRef(scriptId, assetId) })
  link(scriptId, nodeId)
}

const assetData = (node: NodeOf<'script'>, job: AssetJob, setup: AssetSetup) => ({
  name: job.asset.name,
  prompt: assetPrompt(job.kind, { ...job.asset, description: job.prompt }, node.data.script?.style ?? ''),
  model: setup.model,
  settings: assetSettings(setup),
})

export function upstreamAsset(node: NodeOf<'script'>, job: AssetJob, setup: AssetSetup, outputs: string[] = [], subject?: SubjectLink): string {
  const [w] = sizeFor(ratioOf(setup.ratio))
  const id = useReel.getState().addNode('image', { x: node.position.x - w - UPSTREAM_GAP, y: node.position.y }, { ...assetData(node, job, setup), outputs, subject })
  bindAsset(node.id, job.asset.id, id)
  return id
}

export async function regenerateAsset(node: NodeOf<'script'>, job: AssetJob, setup: AssetSetup) {
  const before = assetNode(node.id, job.asset.id)?.id
  const id = upstreamAsset(node, job, setup)
  await run(id)
  await whenIdle([id])
  if (!nodeById(id)?.data.error || assetNode(node.id, job.asset.id)?.id !== id) return
  const { nodes, edges, setGraph } = useReel.getState()
  setGraph(nodes.filter((x) => x.id !== id), edges.filter((e) => e.source !== id && e.target !== id))
  if (before && nodeById(before)) bindAsset(node.id, job.asset.id, before)
}

export function assetBatch(node: NodeOf<'script'>, jobs: AssetJob[], setup = assetSetup()): string[] {
  if (!jobs.length) return []
  const { addNode } = useReel.getState()
  const [w, h] = sizeFor(ratioOf(setup.ratio))
  const x = node.position.x - GROUP_GAP - GROUP_PAD - w
  const ids = jobs.map((job, i) => {
    const id = addNode('image', { x, y: node.position.y + GROUP_TOP + i * (h + ROW_GAP) }, assetData(node, job, setup))
    bindAsset(node.id, job.asset.id, id)
    return id
  })
  groupNodes(ids, t('p2.assetGroup', groupLabel(node)), `${node.id}:assets@${shortId()}`)
  ids.forEach((id) => void run(id))
  return ids
}

export function prepareAssets(node: NodeOf<'script'>): string[] {
  const script = node.data.script
  if (!script) return []
  const { nodes } = useReel.getState()
  const idle = (a: Asset) => {
    const n = nodes.find((x) => x.data.scriptRef === assetRef(node.id, a.id))
    return !n || (!currentOutput(n) && !n.data.job)
  }
  return assetBatch(node, assetGroups(script).flatMap(([kind, list]) => list.filter((a) => a.description.trim() && idle(a)).map((asset) => ({ kind, asset, prompt: asset.description }))))
}
