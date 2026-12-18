import { useEffect, useRef, useState, type CSSProperties } from 'react'

import { gatherInputs, inputKey, type Inputs } from '../generation/generate'
import { t } from '../platform/i18n'
import { cancel, queuedThisSession, run, runOn, useCancelling, useExecuting, useLoadingModels, usePhase, usePrepared, useSteps } from '../generation/jobs'
import { usePreview } from '../generation/previews'
import { hostNames, useInstances } from '../platform/gateway/instances'
import { useUnreachable } from '../platform/gateway/queue'
import { nodeIndex } from '../canvas/derived'
import { nodeById, upstream, useReel, type Job, type ReelNode } from '../canvas/store'
import { ask } from '../ui/ask'
import { IconCheck, IconChevron, IconClose, IconCopy, IconRefresh, stroke } from '../ui/icons'
import { Popover } from '../ui/Popover'
import '../styles/canvas.css'

const IconWarn = ({ size = 16 }: { size?: number }) => stroke(size, <path d="M8.6 3.4L2 15a1.6 1.6 0 001.4 2.4h13.2A1.6 1.6 0 0018 15L11.4 3.4a1.6 1.6 0 00-2.8 0zM10 8v3.5M10 14.2v.1" />)

export function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  return <>{Math.max(0, Math.round((now - since) / 1000))}s</>
}

/** From this share of the progress on the cancel dialog says the job is nearly done. */
const NEARLY_DONE = 0.9

export async function stopJob(node: ReelNode) {
  const job = node.data.job
  if (!job) return
  const progress = useReel.getState().progress[job.id]
  const phase = usePhase.getState()[job.id]
  const pct = `${Math.round((progress ?? 0) * 100)}%`
  const title = phase && 'ahead' in phase ? '' : progress ? t(progress >= NEARLY_DONE ? 'job.cancelAt' : 'job.cancelProgress', pct) : node.type === 'video' ? t('job.cancelVideo') : ''
  if (!title || await ask({ title, message: t('job.cancelMessage'), confirm: t('job.cancelStop'), cancel: t('job.keepGenerating'), danger: true })) await cancel(node.id)
}

/** around the node frame: fills with the progress, sweeps while none is known (queued, loading models) */
export function JobRing({ job }: { job: Job }) {
  const progress = useReel((s) => s.progress[job.id])
  const queued = usePhase((s) => !!s[job.id] && 'ahead' in s[job.id])
  const p = !queued && progress ? progress : 0
  return <div className="cr-ring" data-wait={p > 0 ? undefined : ''} style={{ '--cr-p': p } as CSSProperties} />
}

/**
 * What a job is doing now, in the words every job uses: its queue place, loading models, waiting for a LAN machine that does not answer,
 * generating with its progress, or preparing. `prompt` is the ComfyUI prompt that runs now when it differs from `id` (a chain step).
 */
export function useJobStatus(id: string, started: number, prompt = id) {
  const progress = useReel((s) => s.progress[id])
  const phase = usePhase((s) => s[id])
  const prepared = usePrepared((s) => s[id])
  const executing = useExecuting((s) => !!s[id])
  const loading = useLoadingModels((s) => !!s[id])
  const offline = useUnreachable((s) => s[prompt])
  const machine = useInstances((s) => (offline ? s.instances.find((i) => i.id === offline)?.label ?? offline : ''))
  const queued = !!phase && 'ahead' in phase
  const label = offline ? t('job.unreachable', machine)
    : phase && 'ahead' in phase ? t('job.queued', phase.ahead)
    : loading ? t('job.loadingModels')
    // past the last sampler step the result is still decoded and written to disk, which takes a while for a video
    : progress !== undefined && progress >= 0.999 ? t('job.saving')
    : progress !== undefined ? `${t('node.generating')} ${Math.round(progress * 100)}%`
    : executing || !queuedThisSession(id) ? t('node.generating')
    : prepared !== undefined ? `${t('job.preparing')} ${Math.round(prepared * 100)}%` : t('job.preparing')
  return { label, queued, offline: !!offline, progress: !queued && !loading && !offline ? progress : undefined, since: phase && 'since' in phase ? phase.since : started }
}

/** A node's running job with its status and a cancel button, or, after a cancel, "cancelling" until its machine has stopped it. */
export function Running({ node }: { node: ReelNode }) {
  const cancelling = useCancelling((s) => !!s[node.id])
  if (node.data.job) return <Live node={node} />
  return cancelling ? <div className="cr-running is-cancelling"><span className="cr-spinner" /><div className="cr-running-text">{t('job.cancelling')}</div></div> : null
}

function Live({ node }: { node: ReelNode }) {
  const job = node.data.job!
  const preview = usePreview((s) => s[job.chain?.prompt ?? job.id])
  const counted = useSteps((s) => s[job.id])
  const steps = counted ?? (job.chain && job.chain.plan.steps > 1 ? [job.chain.done.length + 1, job.chain.plan.steps] : null)
  const { label, queued, since } = useJobStatus(job.id, job.started, job.chain?.prompt ?? job.id)
  return (
    <div className={`cr-running${preview ? ' has-preview' : ''}`}>
      {preview && <img className="cr-running-preview" src={preview} alt="" draggable={false} />}
      {steps && <div className="cr-running-step">{t('job.step', steps[0], steps[1])}</div>}
      <div className="cr-running-text">{label}{!queued && <> · <Elapsed since={since} /></>}</div>
      <button className="cr-running-stop nodrag" onClick={() => void stopJob(node)}><IconClose size={12} />{t('job.cancel')}</button>
    </div>
  )
}

function CopyId({ id }: { id: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <span className="cr-fail-id">
      <span title={id}>TaskID: {id}</span>
      <button className="nodrag" title={t(copied ? 'job.copied' : 'job.copyId')} onClick={() => void navigator.clipboard.writeText(id).then(() => setCopied(true))}>
        {copied ? <IconCheck size={12} /> : <IconCopy size={12} />}
      </button>
    </span>
  )
}

function upstreamChanged(node: ReelNode): boolean {
  const [old] = JSON.parse(node.data.genKey!) as [Partial<Inputs>]
  const now = gatherInputs(node)
  const texts = upstream(node.id).filter((n) => n.type === 'text').map((n) => n.data.text.trim()).filter(Boolean).join('\n')
  return JSON.stringify([old.images, old.videos, old.audios, old.control]) !== JSON.stringify([now.images, now.videos, now.audios, now.control]) || !String(old.prompt ?? '').startsWith(texts)
}

export function Stale({ node }: { node: ReelNode }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const stale = useReel((s) => {
    const live = nodeIndex(s.nodes).get(node.id)
    return !!live?.data.genKey && !live.data.job && live.data.outputs.length > 0 && inputKey(live) !== live.data.genKey
  })
  if (!stale) return null
  const close = () => setOpen(false)
  return (
    <>
      <button ref={ref} className={`cr-stale nodrag${open ? ' is-open' : ''}`} onClick={() => setOpen(!open)}>
        <IconWarn size={14} />{t('job.stale')}<IconChevron size={10} />
      </button>
      <Popover anchor={ref.current} open={open} onClose={close} placement="bottom" className="cr-zoom-menu cr-stale-menu">
        <div className="cr-stale-hint">{t(upstreamChanged(node) ? 'job.staleHint' : 'job.staleOwn')}</div>
        <button onClick={() => { close(); void run(node.id) }}><IconRefresh size={14} />{t('job.staleRegenerate')}</button>
        <button onClick={() => { close(); useReel.getState().patch(node.id, { genKey: inputKey(nodeById(node.id)!) }) }}><IconClose size={14} />{t('job.staleDismiss')}</button>
      </Popover>
    </>
  )
}

/** The machine's own text of a failure, folded away under the short line. */
function Details({ text }: { text?: string }) {
  const [open, setOpen] = useState(false)
  if (!text) return null
  return (
    <>
      <button className="cr-fail-details nodrag" aria-expanded={open} onClick={() => setOpen(!open)}>{t('fail.details')}<IconChevron size={10} /></button>
      {open && <pre className="cr-fail-raw nodrag nopan nowheel">{text}</pre>}
    </>
  )
}

export function Failure({ node, covered }: { node: ReelNode; covered: boolean }) {
  const { error, errorDetail, retryOn, failedJob, job } = node.data
  if (!error || job) return null
  if (covered) return <div className="cr-node-error" title={errorDetail ? `${error}

${errorDetail}` : error}>{error}</div>
  return (
    <div className="cr-fail">
      <IconWarn size={36} />
      <b>{t('job.failed')}</b>
      <p title={error}>{error}</p>
      <Details text={errorDetail} />
      {failedJob && <CopyId id={failedJob} />}
      {retryOn?.map((id) => <button key={id} className="cr-fail-retry nodrag" onClick={() => void runOn(node.id, id)}>{t('fail.runThere', hostNames([id])[0])}</button>)}
      <button className="cr-fail-retry nodrag" onClick={() => void run(node.id)}>{t('job.regenerate')}</button>
    </div>
  )
}
