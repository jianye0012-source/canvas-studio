import { interrupt } from '../platform/gateway/queue'
import { followJob, queueJob } from '../generation/jobs'
import { saveBlob } from '../platform/download'
import { t } from '../platform/i18n'
import { sizeFor } from '../canvas/layout'
import { recordHistory } from '../library/library'
import { titleCardGraph, titleMotionGraph } from './opening'
import { lookOf } from './presets'
import { addVersion, openingOf, removeVersion, updateVersion, useOpening, type OpeningVersion } from './store'
import type { Built } from '../generation/ops'
import { rightOf } from '../canvas/placement'
import { nodeById, useReel } from '../canvas/store'

const watching = new Set<string>()

function buildFor(v: OpeningVersion): Promise<Built> {
  if (v.source === 'design') return titleCardGraph(v.base!, v.title!, lookOf('design', v.preset ?? 'default'))
  return titleMotionGraph(v.base!, lookOf('motion', v.preset ?? 'default'), v.first, v.resolution)
}

const loading = (nodeId: string, id: string) => openingOf(nodeId).versions.some((v) => v.id === id && v.status === 'loading')

async function follow(nodeId: string, id: string, job: string, result: string) {
  if (watching.has(id)) return
  watching.add(id)
  try {
    const [url] = await followJob(job, result, () => loading(nodeId, id))
    const v = openingOf(nodeId).versions.find((x) => x.id === id)
    updateVersion(nodeId, id, { url, status: undefined, job: undefined })
    if (v) recordHistory([{ src: url, kind: v.kind, name: t('op.entry'), prompt: '', project: useReel.getState().id, node: nodeId, created: Date.now() }])
  } catch (e) {
    if (loading(nodeId, id)) updateVersion(nodeId, id, { status: 'failed', error: e instanceof Error ? e.message : String(e) })
  } finally {
    watching.delete(id)
  }
}

export async function generate(part: Omit<OpeningVersion, 'id' | 'created' | 'url'>) {
  const { nodeId } = useOpening.getState()
  if (!nodeId) return
  const v = addVersion({ ...part, url: '', status: 'loading' })
  try {
    const built = await buildFor(v)
    const result = ''
    const job = await queueJob(built)
    updateVersion(nodeId, v.id, { job, result })
    await follow(nodeId, v.id, job, result)
  } catch (e) {
    updateVersion(nodeId, v.id, { status: 'failed', error: e instanceof Error ? e.message : String(e) })
  }
}

export function retry(v: OpeningVersion) {
  removeVersion(v.id)
  const { source, kind, base, origin, title, preset, first, resolution } = v
  void generate({ source, kind, base, origin, title, preset, first, resolution })
}

export function resumeOpening(nodeId: string) {
  for (const v of openingOf(nodeId).versions) if (v.status === 'loading' && v.job && v.result) void follow(nodeId, v.id, v.job, v.result)
}

export async function cancelVersion(v: OpeningVersion) {
  removeVersion(v.id)
  if (v.job) await interrupt(v.job)
}

export function sendToCanvas(v: OpeningVersion, aspect: number): boolean {
  const source = nodeById(useOpening.getState().nodeId ?? '')
  if (!source) return false
  const { addNode, link } = useReel.getState()
  const id = addNode(v.kind, rightOf(source, ...sizeFor(aspect)), { outputs: [v.url], aspect, name: t('op.entry') })
  link(source.id, id)
  return true
}

export async function downloadOpening(url: string, kind: 'image' | 'video') {
  saveBlob(await (await fetch(url)).blob(), `${t('op.entry')}-${useOpening.getState().title.trim() || 'opening'}.${kind === 'video' ? 'mp4' : 'png'}`)
}
