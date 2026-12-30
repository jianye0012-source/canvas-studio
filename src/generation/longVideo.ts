import { interrupt } from '../platform/gateway/queue'
import { FPS, joinGraph, OVERLAP } from './continuation'
import { groupNodes } from '../canvas/commands'
import { focusOn } from '../canvas/focus'
import { inputKey } from './generate'
import { t } from '../platform/i18n'
import { shortId } from '../platform/id'
import { cancel, run, runBuilt, setSteps, type JobKind } from './jobs'
import { setProgress } from './progress'
import { BASE } from '../canvas/layout'
import { ask } from '../platform/llm'
import { fill } from '../platform/prompt'
import longVideo from './prompts/long-video.md?raw'
import { videoDims } from '../platform/media'
import { AUTO_RATIO, modelsFor, ONE_PASS_MAX } from './models'
import { defaultSettings } from './settings'
import type { Built } from './ops'
import { rightOf } from '../canvas/placement'
import { currentOutput, isKind, kindNode, nodeById, upstream, useReel, type NodeOf, type ReelNode } from '../canvas/store'

const LONG_JOB = 'long-'
export const LONG_RANGE = { min: 30, max: 300, default: 30 }
const SEGMENT = 15
const GAP = 80

export interface Segment { image: string; prompt: string; duration: number; cut: boolean }

/** A stretch of the plan filmed as one take: a cut opens it from a keyframe, or it carries on the take before it (`cut` false). */
export interface Take { cut: boolean; image: string; prompt: string; duration: number }

/** How a continuing part is filmed and where its times count from: in one pass with the parts before it, or on its own run. */
const CARRY = {
  pass: [`such parts are filmed together in one continuous take of up to ${ONE_PASS_MAX} seconds,`, 'the start of the shot it belongs to (a part with "cut": false goes on counting from the part before)'],
  part: ['such a part opens on the last frames of the part before it,', 'the start of that part'],
}

export const planSystem = (count: number, seconds: number, onePass = false) => {
  const [carry, clock] = CARRY[onePass ? 'pass' : 'part']
  return fill(longVideo, { count, seconds, segment: SEGMENT, carry, clock })
}

/**
 * The takes of a plan: every part is a take, and a part that carries on the shot opens on the last frames of the take before. With
 * `onePass` the parts of each continuous shot are joined into takes of up to ONE_PASS_MAX seconds, made in one sampling pass with
 * context windows; a longer shot goes on in a further take, and every cut starts a new take from its keyframe.
 */
export function takesOf(plan: Segment[], onePass = false): Take[] {
  const takes: Take[] = []
  for (const s of plan) {
    const last = takes[takes.length - 1]
    if (onePass && last && !s.cut && last.duration + s.duration <= ONE_PASS_MAX) {
      last.prompt = `${last.prompt}\n${s.prompt}`
      last.duration += s.duration
    } else takes.push({ cut: s.cut || !last, image: s.image, prompt: s.prompt, duration: s.duration })
  }
  return takes
}

async function planLong(node: NodeOf<'video'>): Promise<Segment[]> {
  const seconds = node.data.settings.duration
  const count = Math.ceil(seconds / SEGMENT)
  const text = await ask(node.data.prompt.trim(), planSystem(count, seconds, !!node.data.settings.onePass), upstream(node.id).filter((n) => n.type === 'image' && n.data.outputs.length).map((n) => n.data.outputs[0]).slice(0, 1))
  const list: Segment[] = JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1))
  return list.filter((s) => s.prompt?.trim()).map((s, i) => ({
    image: (s.image || s.prompt).trim(),
    prompt: s.prompt.trim(),
    duration: Math.min(SEGMENT, Math.max(5, Math.round(Number(s.duration) || SEGMENT))),
    cut: i === 0 || s.cut !== false,
  }))
}

const contentEnd = (s: Take) => (s.cut ? 0 : OVERLAP) + Math.round(s.duration * FPS)

const longGroupRef = (id: string) => `${id}:long`

const pairsOf = (n: ReelNode | undefined) => (isKind(n, 'video') && n.data.long) || []

export const longGroup = (id: string) => useReel.getState().nodes.find((n) => n.type === 'group' && n.data.scriptRef === longGroupRef(id))

function expand(node: NodeOf<'video'>, plan: Segment[]): [string, string][] {
  const { addNode, link, patch } = useReel.getState()
  const refs = upstream(node.id).filter((n) => n.type === 'image')
  const { ratio, resolution, quality } = node.data.settings
  const width = node.measured?.width ?? BASE
  const takes = takesOf(plan, !!node.data.settings.onePass)
  const origin = rightOf(node, 2 * width + GAP, takes.length * (BASE + GAP))
  const pairs: [string, string][] = []
  takes.forEach((s, i) => {
    const y = origin.y + i * (BASE + GAP)
    const video = addNode('video', { x: origin.x + width + GAP, y }, { name: `${node.data.name} · ${i + 1}`, prompt: s.prompt, model: node.data.model })
    const settings = { ...defaultSettings('video'), ratio: 'auto', resolution, quality, duration: s.duration, count: 1 }
    if (!s.cut) {
      patch(video, { settings: { ...settings, mode: refs.length ? 'reference' : 'videoRef', tail: contentEnd(takes[i - 1]) - OVERLAP } })
      link(pairs[i - 1][1], video)
      refs.forEach((r) => link(r.id, video))
      pairs.push(['', video])
      return
    }
    const frame = addNode('image', { x: origin.x, y }, { name: `${t('long.keyframe')} ${i + 1}`, prompt: s.image, model: modelsFor('image')[0].id })
    // a fast long video gets fast keyframes too: a 25-step still ahead of each 6-step take cost more than the take
    patch(frame, { settings: { ...defaultSettings('image'), ratio: ratio === 'auto' ? '16:9' : ratio, resolution: '1K', quality: quality === 'fast' ? 'low' : 'standard' } })
    refs.forEach((r) => link(r.id, frame))
    patch(video, { settings: { ...settings, mode: 'image', ...(s.duration > SEGMENT ? { oneTake: true } : {}) } })
    link(frame, video)
    pairs.push([frame, video])
  })
  const group = groupNodes(pairs.flat().filter(Boolean), t('long.group'), longGroupRef(node.id))
  const { nodes, edges, setGraph } = useReel.getState()
  const hidden = new Set([group, ...pairs.flat().filter(Boolean)])
  setGraph(nodes.map((n) => (hidden.has(n.id) ? { ...n, hidden: true, selected: false } : n)), edges)
  return pairs
}

export async function stitchGraph(takes: NodeOf<'video'>[]): Promise<Built> {
  const [width, height] = await videoDims(currentOutput(takes[0])!)
  return joinGraph(takes.map((v) => ({
    file: currentOutput(v)!,
    skip: v.data.settings.tail !== undefined ? OVERLAP : 0,
    frames: Math.round(v.data.settings.duration * FPS),
  })), width, height)
}

const done = (n?: ReelNode) => !!n && !!currentOutput(n) && !n.data.job

const failed = (n?: ReelNode) => !n || (!!n.data.error && !n.data.job)

function drop(id: string) {
  const group = longGroup(id)
  const { nodes, edges, setGraph } = useReel.getState()
  const gone = new Set(nodes.filter((n) => n.id === group?.id || (group && n.parentId === group.id)).map((n) => n.id))
  for (const n of nodes) if (gone.has(n.id) && n.data.job) void interrupt(n.data.job.id)
  setGraph(nodes.filter((n) => !gone.has(n.id)), edges.filter((e) => !gone.has(e.source) && !gone.has(e.target)))
}

function pump(id: string, job: string): Promise<boolean> {
  const started = new Set<string>()
  let shown = -1
  return new Promise((resolve) => {
    const check = () => {
      const owner = nodeById(id)
      if (owner?.data.job?.id !== job) {
        stop()
        if (!owner) drop(id)
        return resolve(false)
      }
      const pairs = pairsOf(owner)
      const nodes = pairs.map(([f, v]) => [f ? nodeById(f) : null, nodeById(v)] as const)
      if (nodes.some(([f, v]) => failed(v) || (f !== null && failed(f) && !done(v)))) {
        stop()
        return resolve(false)
      }
      const steps = nodes.length + nodes.filter(([f]) => f !== null).length
      const finished = nodes.filter(([, v]) => done(v)).length + nodes.filter(([f]) => f && done(f)).length
      if (finished !== shown) {
        shown = finished
        setProgress(job, (0.95 * finished) / steps)
        setSteps(job, [Math.min(finished + 1, steps), steps + 1])
      }
      if (nodes.every(([, v]) => done(v))) {
        stop()
        return resolve(true)
      }
      const stills = nodes.every(([f]) => !f || done(f))
      nodes.forEach(([f, v], i) => {
        const ready = stills && (f ? done(f) : done(nodes[i - 1]?.[1]))
        const next = f && !done(f) ? f : ready && !currentOutput(v!) ? v! : null
        if (!next || next.data.job || started.has(next.id)) return
        started.add(next.id)
        void run(next.id)
      })
    }
    const stop = useReel.subscribe(check)
    check()
  })
}

async function finish(id: string, job: string) {
  const ok = await pump(id, job)
  const node = nodeById(id)
  setProgress(job, null)
  setSteps(job, null)
  if (node?.data.job?.id !== job) return
  if (!ok) return useReel.getState().patch(id, { job: null, error: t('long.failed') })
  const pairs = pairsOf(node)
  await runBuilt(id, await stitchGraph(pairs.map(([, v]) => nodeById(v) as NodeOf<'video'>)))
  const stitch = nodeById(id)?.data.job?.id
  // the stitch is the last step: pairs, their first frames, then this
  const total = pairs.length + pairs.filter(([f]) => f !== null).length + 1
  if (stitch) setSteps(stitch, [total, total])
}

const locked = (job: string, fn: () => Promise<void>, ifAvailable = false) => (navigator.locks
  ? navigator.locks.request(`comfyreel-job-${job}`, { ifAvailable }, (lock) => (lock ? fn() : undefined))
  : fn())

async function runLong(id: string) {
  const { patch } = useReel.getState()
  const job = { id: `${LONG_JOB}${shortId()}`, started: Date.now(), result: '' }
  const old = longGroup(id)
  if (old) drop(id)
  patch(id, { job, error: '', long: undefined, genKey: inputKey(nodeById(id)!) })
  await locked(job.id, async () => {
    try {
      const plan = await planLong(kindNode(id, 'video')!)
      const node = kindNode(id, 'video')
      if (node?.data.job?.id !== job.id) return
      patch(id, { long: expand(node, plan) })
      await finish(id, job.id)
    } catch (e) {
      if (nodeById(id)?.data.job?.id === job.id) patch(id, { job: null, error: e instanceof Error ? e.message : String(e) })
    }
  })
}

function resumeLong(node: ReelNode) {
  const job = node.data.job!.id
  void locked(job, async () => {
    if (pairsOf(node).length) await finish(node.id, job)
    else useReel.getState().patch(node.id, { job: null })
  }, true)
}

function stopLong(node: ReelNode) {
  for (const [f, v] of pairsOf(node)) for (const s of [f, v]) if (nodeById(s)?.data.job) void cancel(s)
}

function sweepLong() {
  const { nodes } = useReel.getState()
  for (const g of nodes) {
    const owner = g.type === 'group' && g.hidden && g.data.scriptRef?.endsWith(':long') ? g.data.scriptRef.slice(0, -5) : null
    if (owner && !nodeById(owner)) drop(owner)
  }
}

export const LONG_JOBS: JobKind = {
  prefix: LONG_JOB,
  owns: (node) => node.type === 'video' && !node.data.op && node.data.settings.mode === 'long',
  run: runLong,
  stop: stopLong,
  resume: resumeLong,
  sweep: sweepLong,
}

export function showProcess(id: string): boolean {
  const group = longGroup(id)
  if (!group) return false
  const { nodes, edges, setGraph } = useReel.getState()
  setGraph(nodes.map((n) => (n.id === group.id || n.parentId === group.id ? { ...n, hidden: false } : n)), edges)
  focusOn([group.id])
  return true
}

const longSettings = { mode: 'long' as const, ratio: AUTO_RATIO, count: 1 }

export async function longPreset(node: ReelNode) {
  useReel.getState().patch(node.id, { model: modelsFor('video')[0].id, settings: { ...node.data.settings, ...longSettings, duration: LONG_RANGE.max } })
  const { nodes, edges, setGraph } = useReel.getState()
  setGraph(nodes.map((n) => ({ ...n, selected: n.id === node.id })), edges)
}
