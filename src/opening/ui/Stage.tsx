import { useEffect, useRef, useState, type ReactNode } from 'react'

import { t } from '../../platform/i18n'
import { cancelVersion, downloadOpening, retry, sendToCanvas } from '../jobs'
import { currentTab, isReady, setTab, stageVersion, useOpening, type OpeningVersion } from '../store'
import { Elapsed, useJobStatus } from '../../nodes/JobStatus'
import { ask } from '../../ui/ask'
import { IconDownload } from '../../ui/icons'
import { toast } from '../../ui/Toast'
import { IconMotion, IconToCanvas, IconWarn } from './icons'

const GUIDE_KEY = 'comfyreel.opening.motionGuide'

function seenGuide() {
  try { return localStorage.getItem(GUIDE_KEY) === '1' } catch { return true }
}

function Guide() {
  return (
    <div className="cr-op-guide">
      <div className="cr-op-guide-art"><span>{t('op.entry')}</span></div>
      <h2>{t('op.guideTitle')}</h2>
      <p>{t('op.guideSubtitle')}</p>
    </div>
  )
}

function Pending({ v }: { v: OpeningVersion }) {
  const { label, queued, progress, since } = useJobStatus(v.job ?? '', v.created)
  const cancel = async () => {
    if (await ask({ title: t('op.cancelTitle'), message: t('op.cancelMessage'), confirm: t('op.cancelConfirm'), danger: true })) await cancelVersion(v)
  }
  return (
    <div className="cr-op-pending-box">
      <div className="cr-op-pending">
        <span className="cr-op-pending-fill" style={{ width: `${Math.round((progress ?? 0) * 100)}%` }} />
        <span className="cr-op-pending-text">{label}{!queued && <> · <Elapsed since={since} /></>}</span>
        <button onClick={() => void cancel()}>{t('ask.cancel')}</button>
      </div>
      <small>{t(v.kind === 'video' ? 'op.generatingMotionExitHint' : 'op.designingExitHint')}</small>
    </div>
  )
}

function Failed({ v }: { v: OpeningVersion }) {
  return (
    <div className="cr-op-failed">
      <IconWarn />
      <b>{t('op.generateFailedTag')}</b>
      {v.error && <span>{v.error}</span>}
      <button onClick={() => retry(v)}>{t('op.retry')}</button>
    </div>
  )
}

function Actions({ v, aspect }: { v: OpeningVersion; aspect: number }) {
  const tab = useOpening(currentTab)
  const designed = v.source === 'design' && v.kind === 'image'
  const [guide, setGuide] = useState(() => !seenGuide())
  const dismiss = () => {
    setGuide(false)
    try { localStorage.setItem(GUIDE_KEY, '1') } catch { }
  }
  return (
    <div className="cr-op-actions">
      <button title={t('op.toolDownload')} onClick={() => void downloadOpening(v.url, v.kind)}><IconDownload size={20} /></button>
      <button title={t('op.toolSendToCanvas')} onClick={() => { if (sendToCanvas(v, aspect)) toast(t('op.sentToCanvas')) }}><IconToCanvas /></button>
      {v.kind === 'image' && (
        <div className="cr-op-actions-motion">
          <button title={t('op.tabMotion')} onClick={() => { dismiss(); setTab('motion'); useOpening.setState({ motionRef: v.url }) }}><IconMotion size={20} /></button>
          {guide && designed && tab === 'design' && (
            <section className="cr-op-motion-guide" aria-live="polite">
              <p>{t('op.motionGuideTip')}</p>
              <button onClick={dismiss}>{t('op.gotIt')}</button>
            </section>
          )}
        </div>
      )}
    </div>
  )
}

export function Stage({ overlay, tools }: { overlay?: ReactNode; tools?: ReactNode }) {
  const v = useOpening(stageVersion)
  const selected = useOpening((s) => s.selected)
  const tool = useOpening((s) => s.tool)
  const tab = useOpening(currentTab)
  const host = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  const [aspect, setAspect] = useState(16 / 9)
  const pending = !!v && v.status === 'loading'
  const failed = !!v && v.status === 'failed'
  const src = v ? (v.status ? v.base ?? '' : v.url) : ''
  useEffect(() => setZoom(1), [src])
  useEffect(() => {
    const el = host.current
    if (!el || !src || v?.status) return
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      setZoom((z) => Math.min(4, Math.max(0.25, z * Math.exp(-0.0015 * e.deltaY))))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [src, v?.status])
  return (
    <div ref={host} className="cr-op-stage">
      {!v ? <Guide /> : (
        <div className={`cr-op-frame${pending ? ' is-pending' : ''}`}>
          {failed
            ? <div className="cr-op-failed-box" />
            : !src
              ? <div className="cr-op-empty">{t(tab === 'motion' ? 'op.motionEmptyHint' : 'op.designEmptyHint')}</div>
              : v.kind === 'video' && !v.status ? (
                <video
                  className="cr-op-video"
                  src={src}
                  autoPlay
                  controls
                  playsInline
                  style={{ transform: zoom === 1 ? undefined : `scale(${zoom})` }}
                  onLoadedMetadata={(e) => setAspect(e.currentTarget.videoWidth / e.currentTarget.videoHeight)}
                />
              ) : (
                <div className="cr-op-media" style={{ transform: zoom === 1 ? undefined : `scale(${zoom})` }}>
                  <img src={src} alt="" draggable={false} className={pending ? 'is-blur' : ''} onLoad={(e) => setAspect(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)} />
                  {overlay}
                </div>
              )}
          {pending && <div className="cr-op-cover-center"><Pending v={v} /></div>}
          {failed && <div className="cr-op-cover-center"><Failed v={v} /></div>}
          {tool === 'select' && isReady(v) && v.id === selected && <><Actions v={v} aspect={aspect} />{v.kind === 'image' && tools}</>}
        </div>
      )}
    </div>
  )
}
