import { create } from 'zustand'

import type { Preview } from '../platform/gateway/binary'
import { useTasks, type TaskSpec } from '../platform/gateway/tasks'
import { interrupt, queuePrompt, untilStopped, waitForFiles, type QueueState } from '../platform/gateway/queue'
import { buildGraph, canGenerate, inputKey, write, writes } from './generate'
import { shortId } from '../platform/id'
import { recordHistory } from '../library/library'
import { tasksOf, type Built } from './ops'
import { chainDef } from './chains'
import { regenerated, scriptError } from '../script/script'
import { isEdit, isKind, newNodeId, nodeById, useReel, type ChainPlan, type Job, type ReelNode } from '../canvas/store'
import { flush, pull } from '../canvas/sync'
import { setProgress, useProgress } from './progress'
import { finishRender } from '../timeline/export'
import { onComfyEvent, PREVIEW } from '../platform/gateway/ws'
import { clearPreview, setExecuting, showPreview } from './previews'
import { failure } from './failure'
import { askAgain } from '../platform/llm'
import { t } from '../platform/i18n'
import { rememberUse } from './lastUsed'
import { pendingAsset, rerunAsset } from '../charstudio/assets'
import { linkedCharacters, markUsed } from '../library/recent'

const AGENT_JOB = 'agent-'

export interface JobKind {
  prefix: string
  owns: (node: ReelNode) => boolean
  run: (nodeId: string) => Promise<void>
  stop: (node: ReelNode) => void
  resume: (node: ReelNode) => void
  sweep: () => void
}

let kinds: JobKind[] = []

const kindOf = (jobId: string) => kinds.find((k) => jobId.startsWith(k.prefix))

export type Phase = { ahead: number } | { since: number }

export const usePhase = create<Record<string, Phase>>(() => ({}))

export const usePrepared = create<Record<string, number>>(() => ({}))

export const useExecuting = create<Record<string, boolean>>(() => ({}))

/**
 * Jobs whose ComfyUI is loading weights right now, which can take minutes when VRAM is full. Loader nodes only read the files:
 * ComfyUI moves the weights in when a sampler or text encoder that uses them starts, before its first progress tick.
 */
export const useLoadingModels = create<Record<string, boolean>>(() => ({}))

/** [current, total] for jobs whose steps are not a chain plan (long video) */
export const useSteps = create<Record<string, [number, number]>>(() => ({}))

export const setSteps = (jobId: string, steps: [number, number] | null) => useSteps.setState(({ [jobId]: _, ...rest }) => (steps ? { ...rest, [jobId]: steps } : rest), true)

const sizes = new Map<string, number>()
const cached = new Map<string, number>()
const loaders = new Map<string, Set<string>>()
const modelLoaders = new Map<string, Set<string>>()
const modelUsers = new Map<string, Set<string>>()
const ticked = new Map<string, Set<string>>()

/** Whether `node` of the prompt is loading weights: a model loader, or a weight user that has not ticked its progress yet. */
const loadingIn = (_promptId: string, _node: string) => false

const tick = (promptId: string, node: string) => {
  if (!ticked.has(promptId)) ticked.set(promptId, new Set())
  ticked.get(promptId)!.add(node)
}

/** After a websocket reconnect ComfyUI repeats the running node without its prompt id: that is the job of ours ComfyUI runs now. */
const runningHere = () => [...sizes.keys()].filter((id) => { const p = usePhase.getState()[id]; return p && 'since' in p }).pop()

const setLoading = (promptId: string, on: boolean) => {
  if (!!useLoadingModels.getState()[promptId] !== on) useLoadingModels.setState(({ [promptId]: _, ...rest }) => (on ? { ...rest, [promptId]: true } : rest), true)
}

const QUEUED_KEEP = 512

/** Prompt ids this tab queued, for the "queued here or elsewhere" label; bounded so a long session cannot grow it forever. */
const queuedHere = new Set<string>()

function keepQueued(id: string) {
  queuedHere.add(id)
  if (queuedHere.size <= QUEUED_KEEP) return
  for (const old of queuedHere) {
    if (queuedHere.size <= QUEUED_KEEP) break
    queuedHere.delete(old)
  }
}

const followed = new Set<string>()

const unfollow = (promptId: string) => {
  followed.delete(promptId)
  clearPreview(promptId)
}

export const queuedThisSession = (promptId: string) => queuedHere.has(promptId)

const runsOf = (job: Job | null | undefined) => (job ? [job.id, ...(job.queue ?? [])] : [])

const live = (nodeId: string, promptId: string) => runsOf(nodeById(nodeId)?.data.job).includes(promptId)

const without = (job: Job, promptId: string): Job | null => {
  const [id, ...queue] = runsOf(job).filter((p) => p !== promptId)
  return id ? { ...job, id, queue } : null
}

/** Keeps the queue position of `promptId`, or when it started running, under `key`. */
function place(key: string, promptId: string, queue: QueueState) {
  const at = queue.pending.indexOf(promptId)
  const prev = usePhase.getState()[key]
  if (at >= 0) usePhase.setState({ [key]: { ahead: queue.running.length + at } })
  else if (!prev || 'ahead' in prev) usePhase.setState({ [key]: { since: Date.now() } })
}

function track(nodeId: string, promptId: string, queue: QueueState): boolean {
  if (!live(nodeId, promptId)) return false
  place(promptId, promptId, queue)
  return true
}

function forget(promptId: string) {
  unfollow(promptId)
  queuedHere.delete(promptId)
  setProgress(promptId, null)
  setSteps(promptId, null)
  usePhase.setState(({ [promptId]: _, ...rest }) => rest, true)
  usePrepared.setState(({ [promptId]: _, ...rest }) => rest, true)
  useExecuting.setState(({ [promptId]: _, ...rest }) => rest, true)
  setLoading(promptId, false)
  sizes.delete(promptId)
  cached.delete(promptId)
  loaders.delete(promptId)
  modelLoaders.delete(promptId)
  modelUsers.delete(promptId)
  ticked.delete(promptId)
}

async function watch(nodeId: string, promptId: string, result: string) {
  const { patch } = useReel.getState()
  followed.add(promptId)
  try {
    const files = await waitForFiles(promptId, result, (queue) => track(nodeId, promptId, queue), () => live(nodeId, promptId))
    const node = nodeById(nodeId)
    if (!node?.data.job || !live(nodeId, promptId)) return
    const render = isEdit(node)
    const job = without(node.data.job, promptId)
    patch(nodeId, { ...(render ? {} : { outputs: [...files, ...node.data.outputs], current: 0 }), job, ...(job ? {} : { error: node.data.failedJob ? node.data.error : '' }) })
    const owner = render ? files[0] && finishRender(nodeId, files[0], node.data.job.target) : node
    if (owner && (owner.type === 'image' || owner.type === 'video' || owner.type === 'audio')) {
      const { id: project } = useReel.getState()
      recordHistory(files.map((src) => ({ src, kind: owner.type as 'image' | 'video' | 'audio', name: owner.data.name, prompt: owner.data.prompt, project, node: owner.id, created: Date.now() })))
    }
  } catch (e) {
    const job = nodeById(nodeId)?.data.job
    if (!job || !live(nodeId, promptId)) return
    const failed = await failure(e)
    if (live(nodeId, promptId)) patch(nodeId, { job: without(nodeById(nodeId)!.data.job!, promptId), ...failed, failedJob: promptId })
  } finally {
    forget(promptId)
  }
}

/**
 * Queues a job that a feature away from the canvas nodes follows itself (the opening editor), with the bookkeeping node jobs get:
 * its queue place, model loading and progress show through the same stores.
 */
export const queueJob = async (task: TaskSpec | Built, runOn?: string) => (await enqueue('kind' in task ? { task } : task, runOn))[0]

/** Waits for the files of a job from `queueJob` while `alive` says it is still wanted. */
export async function followJob(promptId: string, result: string, alive: () => boolean): Promise<string[]> {
  followed.add(promptId)
  try {
    return await waitForFiles(promptId, result, (queue) => {
      if (!alive()) return false
      place(promptId, promptId, queue)
      return true
    }, alive)
  } finally {
    forget(promptId)
  }
}

const held = (id: string, fn: () => Promise<void>) => (navigator.locks ? navigator.locks.request(`comfyreel-job-${id}`, fn) : fn())

/** Prompts and chain jobs this tab follows or waits to follow. */
const tended = new Set<string>()

async function tend(id: string, fn: () => Promise<void>) {
  if (tended.has(id)) return
  tended.add(id)
  try {
    await fn()
  } finally {
    tended.delete(id)
  }
}

/** How long a job waits for the newest copy of the project before it is followed on the copy at hand. */
const PULL_WAIT_MS = 4000

const within = (work: Promise<unknown>, ms: number) => new Promise<void>((resolve) => {
  // one timer, always cleared: a wait that resolved early must not leave a timeout behind on every job
  const timer = setTimeout(resolve, ms)
  const done = () => { clearTimeout(timer); resolve() }
  work.then(done, done)
})

// following a job must not hang on the project: a request for it that fails or never answers would leave a finished job undelivered
const follow = (nodeId: string, promptId: string, result: string) => tend(promptId, () => held(promptId, async () => {
  await within(pull(), PULL_WAIT_MS)
  if (!live(nodeId, promptId)) return
  await watch(nodeId, promptId, result)
  void flush()
}))

async function compose(nodeId: string, jobId: string, again = false) {
  const { patch } = useReel.getState()
  try {
    const text = again ? await askAgain(jobId, () => nodeById(nodeId)?.data.job?.id === jobId) : await write(nodeById(nodeId)!, jobId)
    const node = nodeById(nodeId)
    if (node?.data.job?.id !== jobId) return
    if (text === null) return patch(nodeId, { job: null, error: t('job.writeLost') })
    const kept = node.data.text.trim() ? [node.data.text] : []
    const versions = isKind(node, 'text') ? node.data.versions ?? [] : []
    patch(nodeId, isKind(node, 'script') ? { script: regenerated(node, text), job: null, error: '' } : { text, versions: [...new Set([...versions, ...kept, text])], job: null, error: '' })
  } catch (e) {
    const node = nodeById(nodeId)
    if (node?.data.job?.id === jobId) patch(nodeId, { job: null, error: isKind(node, 'script') ? scriptError(e) : e instanceof Error ? e.message : String(e) })
  }
}

const CHAIN_JOB = 'chain-'

function startChain(nodeId: string, plan: ChainPlan, genKey: string) {
  const id = CHAIN_JOB + shortId()
  keepQueued(id)
  useReel.getState().patch(nodeId, { job: { id, started: Date.now(), result: '', chain: { plan, done: [] } }, genKey })
  void tend(id, () => held(id, () => driveChain(nodeId, id)))
}

const chainOf = (nodeId: string, jobId: string) => {
  const job = nodeById(nodeId)?.data.job
  return job?.id === jobId ? job : null
}

async function driveChain(nodeId: string, jobId: string) {
  const { patch } = useReel.getState()
  let inner = ''
  const mirror = useProgress.subscribe((all) => {
    const job = chainOf(nodeId, jobId)
    if (!job?.chain || !inner) return
    const value = (job.chain.done.length + (all[inner] ?? 0)) / job.chain.plan.steps
    if (all[jobId] !== value) setProgress(jobId, value)
  })
  try {
    for (;;) {
      const job = chainOf(nodeId, jobId)
      if (!job?.chain) return
      const { plan, done } = job.chain
      let { prompt, result } = job.chain
      if (!prompt) {
        const def = chainDef(plan.kind)
        if (!def) throw new Error(`unknown job kind ${plan.kind}`)
        const built = await def.step(nodeById(nodeId)!, plan, done.length, done)
        if (!chainOf(nodeId, jobId)) return
        prompt = (await enqueue(built, built.runOn)).join('|')
        result = ''
        patch(nodeId, { job: { ...chainOf(nodeId, jobId)!, chain: { plan, done, prompt, result } } })
      }
      inner = prompt
      followed.add(prompt)
      setProgress(jobId, done.length / plan.steps)
      const step = prompt.split('|')[0]
      const parts = await Promise.all(prompt.split('|').map((part) => waitForFiles(part, result!, (queue) => {
        if (!chainOf(nodeId, jobId)) return false
        place(jobId, part, queue)
        if (useExecuting.getState()[part]) useExecuting.setState({ [jobId]: true })
        return true
      }, () => !!chainOf(nodeId, jobId))))
      const files = parts.flat()
      setProgress(step, null)
      unfollow(step)
      const now = chainOf(nodeId, jobId)
      if (!now) return
      if (done.length + 1 < plan.steps) {
        patch(nodeId, { job: { ...now, chain: { plan, done: [...done, files] } } })
        continue
      }
      deliver(nodeId, files)
      await chainDef(plan.kind)?.finish?.(nodeId, plan, [...done, files])
      return
    }
  } catch (e) {
    const job = chainOf(nodeId, jobId)
    if (job) patch(nodeId, { job: null, ...await failure(e), failedJob: job.chain?.prompt ?? jobId })
  } finally {
    mirror()
    if (inner) unfollow(inner)
    queuedHere.delete(jobId)
    setProgress(jobId, null)
    usePhase.setState(({ [jobId]: _, ...rest }) => rest, true)
    useExecuting.setState(({ [jobId]: _, ...rest }) => rest, true)
    await flush()
  }
}

function deliver(nodeId: string, files: string[]) {
  const node = nodeById(nodeId)
  if (!node) return
  useReel.getState().patch(nodeId, { outputs: [...files, ...node.data.outputs], current: 0, job: null, error: '' })
  if (node.type === 'image' || node.type === 'video' || node.type === 'audio') {
    const { id: project } = useReel.getState()
    recordHistory(files.map((src) => ({ src, kind: node.type as 'image' | 'video' | 'audio', name: node.data.name, prompt: node.data.prompt, project, node: node.id, created: Date.now() })))
  }
}

/**
 * ComfyUI starts a job before the answer to its queue request has been read here, so the first events (a cached graph goes
 * straight to its one long node) come for a prompt id nothing knows yet. They are kept for a moment and handled once it is known.
 */
const EARLY_MS = 30000
const EARLY_MAX = 64
const early = new Map<string, { at: number; events: [type: string, data: unknown][] }>()
const onEvent: Record<string, (data: any) => void> = {}

function keepEarly(promptId: string, type: string, data: unknown) {
  // a job found running after a reload is never queued here: its previews still need the prompt that runs
  if (type === 'executing') setExecuting((data as { node?: string | null }).node ? promptId : null)
  const now = Date.now()
  for (const [id, kept] of early) if (now - kept.at > EARLY_MS) early.delete(id)
  const kept = early.get(promptId) ?? { at: now, events: [] }
  if (kept.events.length < EARLY_MAX) kept.events.push([type, data])
  early.set(promptId, kept)
}

/** Queues every task of a build; returns their ids. */
async function enqueue(built: Built, runOn?: string): Promise<string[]> {
  const ids: string[] = []
  try {
    for (const task of tasksOf(built)) {
      const id = await queuePrompt(task, runOn)
      keepQueued(id)
      sizes.set(id, 1)
      const kept = early.get(id)
      early.delete(id)
      for (const [type, data] of kept?.events ?? []) onEvent[type]?.(data)
      ids.push(id)
    }
  } catch (e) {
    for (const id of ids) void interrupt(id)
    throw e
  }
  if (!ids.length) throw new Error('nothing to run')
  return ids
}

/** Nodes whose run is being built: a second run of one of them before its job is set is dropped. */
const starting = new Set<string>()

export const isStarting = (nodeId: string) => starting.has(nodeId)

export const run = (nodeId: string) => runOn(nodeId)

/** Runs a node's generation on machine `on` instead of the chosen one: a failure offers another machine that has what it needs. */
export async function runOn(nodeId: string, on?: string) {
  if (starting.has(nodeId)) return
  starting.add(nodeId)
  try {
    return await start(nodeId, on)
  } finally {
    starting.delete(nodeId)
  }
}

async function start(nodeId: string, on?: string) {
  const node = nodeById(nodeId)
  if (!node || node.data.job) return
  const asset = pendingAsset(node)
  if (asset) return void rerunAsset(asset)
  if (!canGenerate(node)) return
  const kind = kinds.find((k) => k.owns(node))
  if (kind) return void kind.run(nodeId)
  if (!node.data.op) rememberUse(node.type, { model: node.data.model, ratio: (node.data.settings as { ratio?: string }).ratio })
  const { patch } = useReel.getState()
  patch(nodeId, { error: '', errorDetail: undefined, retryOn: undefined, failedJob: undefined })
  try {
    const genKey = inputKey(node)
    if (writes(node)) {
      const id = AGENT_JOB + shortId()
      patch(nodeId, { job: { id, started: Date.now(), result: '' }, genKey })
      // saved at once, so the prompt and the running job are there when the page comes back
      void flush()
      void held(id, () => compose(nodeId, id))
      return
    }
    const first = await buildGraph(node)
    if (first.chain) {
      startChain(nodeId, first.chain, genKey)
      return
    }
    const runs = node.type === 'video' && !node.data.op ? Math.max(1, Math.min(4, node.data.settings.count)) : 1
    const builds = [first]
    for (let i = 1; i < runs; i++) builds.push(await buildGraph(node, i))
    const ids: string[] = []
    try {
      for (const b of builds) ids.push(...await enqueue(b, b.runOn ?? on))
    } catch (e) {
      for (const id of ids) void interrupt(id)
      throw e
    }
    patch(nodeId, { job: { id: ids[0], started: Date.now(), result: '', queue: ids.slice(1), ...(isEdit(node) ? { target: newNodeId('video') } : {}) }, genKey })
    ids.forEach((id) => void follow(nodeId, id, ''))
    void markUsed(linkedCharacters(node))
  } catch (e) {
    patch(nodeId, await failure(e))
  }
}

export async function runBuilt(nodeId: string, built: Built) {
  const [id, ...queue] = await enqueue(built, built.runOn)
  useReel.getState().patch(nodeId, { job: { id, started: Date.now(), result: '', queue } })
  for (const one of [id, ...queue]) void follow(nodeId, one, '')
}

/** Nodes whose cancelled job is still on its machine (node id → when cancel was pressed): they show as cancelling until it has stopped. */
export const useCancelling = create<Record<string, number>>(() => ({}))

/** Sends the cancel for these prompts and keeps `nodeId` shown as cancelling until their machine has stopped them all. */
export async function stopPrompts(nodeId: string, ids: string[]) {
  useCancelling.setState({ [nodeId]: Date.now() })
  try {
    for (const id of ids) await interrupt(id)
    await untilStopped(ids)
  } finally {
    useCancelling.setState(({ [nodeId]: _, ...rest }) => rest, true)
  }
}

export async function cancel(nodeId: string) {
  const node = nodeById(nodeId)
  const job = node?.data.job
  if (!job) return
  useReel.getState().patch(nodeId, { job: null })
  const kind = kindOf(job.id)
  if (kind) return kind.stop(node)
  if (job.id.startsWith(AGENT_JOB)) return
  await stopPrompts(nodeId, job.chain?.prompt ? job.chain.prompt.split('|') : [...(job.queue ?? []), job.id])
}

/** Follows every ComfyUI job on the canvas that nothing in this tab follows: after a reload, and for a job whose follower ended early. */
function adopt() {
  for (const node of useReel.getState().nodes) {
    const job = node.data.job
    if (!job || kindOf(job.id) || job.id.startsWith(AGENT_JOB)) continue
    if (job.chain) {
      const go = () => driveChain(node.id, job.id)
      void tend(job.id, async () => { await (navigator.locks ? navigator.locks.request(`comfyreel-job-${job.id}`, { ifAvailable: true }, (lock) => (lock ? go() : undefined)) : go()) })
    }
    else for (const id of runsOf(job)) void follow(node.id, id, job.result)
  }
}

function resume() {
  for (const k of kinds) k.sweep()
  const { nodes } = useReel.getState()
  for (const node of nodes) {
    const job = node.data.job
    const kind = job && kindOf(job.id)
    if (kind) kind.resume(node)
    // a writing job whose page went away is collected from the server, which kept it running
    else if (job?.id.startsWith(AGENT_JOB)) {
      const collect = () => (writes(node) ? compose(node.id, job.id, true) : useReel.getState().patch(node.id, { job: null }))
      void (navigator.locks ? navigator.locks.request(`comfyreel-job-${job.id}`, { ifAvailable: true }, (lock) => (lock ? collect() : undefined)) : collect())
    }
  }
  adopt()
}

/** How often the canvas is checked for a running job nobody follows: its result then comes from the history, whatever the socket missed. */
const ADOPT_MS = 5000

export function startJobs(extra: JobKind[]): () => void {
  kinds = extra
  const on = <T extends { prompt_id?: string }>(type: string, handle: (d: T) => void) => {
    onEvent[type] = handle
    return onComfyEvent(type, (d: T) => (d?.prompt_id && !sizes.has(d.prompt_id) ? keepEarly(d.prompt_id, type, d) : handle(d)))
  }
  const stops = [
    onComfyEvent('progress', (d: { prompt_id?: string; value?: number; max?: number; node?: string }) => {
      if (d?.prompt_id && d.max) setProgress(d.prompt_id, Number(d.value) / Number(d.max))
      if (d?.prompt_id && d.node && sizes.has(d.prompt_id)) {
        tick(d.prompt_id, d.node)
        setLoading(d.prompt_id, false)
      }
    }),
    onComfyEvent(PREVIEW, (p: Preview) => showPreview(p, (id) => followed.has(id))),
    on('executing', (d: { prompt_id?: string; node?: string | null }) => {
      const promptId = d?.prompt_id ?? (d?.node ? runningHere() : undefined)
      setExecuting(d?.node && promptId ? promptId : null)
      if (!promptId || !d.node || !sizes.has(promptId)) return
      setLoading(promptId, loadingIn(promptId, d.node))
      if (!loaders.get(promptId)?.has(d.node)) useExecuting.setState({ [promptId]: true })
    }),
    on('execution_cached', (d: { prompt_id: string; nodes: string[] }) => {
      if (sizes.has(d.prompt_id)) cached.set(d.prompt_id, d.nodes.length)
    }),
    on('progress_state', (d: { prompt_id: string; nodes: Record<string, { state: string; value?: number }> }) => {
      const total = sizes.get(d.prompt_id)
      if (!total) return
      const done = Object.values(d.nodes).filter((n) => n.state === 'finished').length + (cached.get(d.prompt_id) ?? 0)
      usePrepared.setState({ [d.prompt_id]: Math.min(1, done / total) })
      const running = Object.entries(d.nodes).filter(([, n]) => n.state === 'running')
      for (const [id, n] of running) if (Number(n.value) > 0) tick(d.prompt_id, id)
      if (running.length) setLoading(d.prompt_id, running.some(([id]) => loadingIn(d.prompt_id, id)))
    }),
  ]
  // server tasks report their state on the socket: queue place, start, progress
  stops.push(useTasks.subscribe((all, before) => {
    for (const [id, state] of Object.entries(all)) {
      if (before[id] === state) continue
      if (state.status === 'queued') usePhase.setState({ [id]: { ahead: 0 } })
      if (state.status === 'running') {
        const prev = usePhase.getState()[id]
        if (!prev || 'ahead' in prev) usePhase.setState({ [id]: { since: Date.now() } })
        if (!useExecuting.getState()[id]) useExecuting.setState({ [id]: true })
        if (state.progress > 0) setProgress(id, state.progress)
      }
    }
  }))
  resume()
  const sweep = setInterval(adopt, ADOPT_MS)
  return () => {
    clearInterval(sweep)
    kinds = []
    for (const stop of stops) stop()
  }
}
