import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../../platform/i18n'
import { useReel } from '../../canvas/store'
import { canRecord } from '../../three/record'
import { IconClose } from '../../ui/icons'
import { commit } from '../edit'
import { addPerformer, captureMotion, MOCAP_FPS, MOCAP_MAX_SECONDS, sampleVideo, type Take } from '../mocap'
import { scene, useDirector } from '../store'
import { useTimeline } from '../timelineState'
import { SliderRow } from './fields'
import '../../styles/director3d.css'

type Source = 'video' | 'camera'

function chooseVideo(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'video/*'
    input.onchange = () => resolve(input.files?.[0] ?? null)
    input.oncancel = () => resolve(null)
    input.click()
  })
}

export function MocapDialog({ onClose }: { onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [source, setSource] = useState<Source>('video')
  const [file, setFile] = useState<string | null>(null)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [seconds, setSeconds] = useState(5)
  const [status, setStatus] = useState<{ text: string; busy: boolean; error?: boolean } | null>(null)
  const [promptId, setPromptId] = useState('')
  const progress = useReel((s) => (promptId ? s.progress[promptId] : undefined))
  const stopped = useRef(false)

  useEffect(() => () => stream?.getTracks().forEach((tr) => tr.stop()), [stream])
  useEffect(() => () => { if (file) URL.revokeObjectURL(file) }, [file])

  const pickVideo = async () => {
    const f = await chooseVideo()
    if (!f) return
    setFile(URL.createObjectURL(f))
    setStatus(null)
  }
  const openCamera = async () => {
    setSource('camera')
    try {
      setStream(await navigator.mediaDevices.getUserMedia({ video: true }))
    } catch {
      setStatus({ text: t('d3m.mocap.cameraPermission'), busy: false, error: true })
    }
  }
  useEffect(() => {
    const el = video.current
    if (!el) return
    if (source === 'camera') el.srcObject = stream
    else {
      el.srcObject = null
      if (file) el.src = file
    }
  }, [source, stream, file])

  const fail = (text: string) => setStatus({ text, busy: false, error: true })
  const run = async () => {
    const el = video.current!
    const time = useTimeline.getState().time
    if (time > scene().animation.duration - 0.1) return fail(t('d3m.mocap.noRoom'))
    if (!(await canRecord(640, 360, MOCAP_FPS))) return fail(t('d3m.mocap.unsupported'))
    if (!el.videoWidth) return fail(t('d3m.mocap.invalidVideo'))
    const live = source === 'camera'
    stopped.current = false
    let take: Take
    try {
      setStatus({ text: t(live ? 'd3m.mocap.recording' : 'd3m.mocap.processing', 0), busy: true })
      if (!live) el.pause()
      take = await sampleVideo(el, live, live ? seconds : el.duration, (k) => {
        if (stopped.current) throw new Error('stopped')
        setStatus({ text: t(live ? 'd3m.mocap.recording' : 'd3m.mocap.processing', Math.round(k * 100)), busy: true })
      })
    } catch {
      return fail(stopped.current ? t('d3m.mocap.takeEmpty') : t('d3m.mocap.invalidVideo'))
    }
    try {
      setStatus({ text: t('d3m.mocap.preparing'), busy: true })
      const motion = await captureMotion(take, setPromptId)
      setStatus({ text: t('d3m.mocap.uploading'), busy: true })
      const next = addPerformer(scene(), motion, take, time, t('d3m.mocap.performer', 1))
      if (!next) return fail(t('d3m.mocap.noRoom'))
      commit(next)
      const { notify } = useDirector.getState()
      notify(t('d3m.mocap.applied', 1))
      notify(t('d3m.mocap.created', 1))
      useTimeline.getState().set({ open: true })
      onClose()
    } catch {
      fail(t('d3m.mocap.takeEmpty'))
    } finally {
      setPromptId('')
    }
  }

  const ready = source === 'camera' ? !!stream : !!file
  const busy = !!status?.busy
  const text = promptId && progress !== undefined ? t('d3m.mocap.processing', Math.round(progress * 100)) : status?.text
  return createPortal(
    <div className="d3m-preview-mask" onClick={() => !busy && onClose()}>
      <div className="d3m-preview d3m-mocap" role="dialog" aria-label={t('d3m.mocap.title')} onClick={(e) => e.stopPropagation()}>
        <header>
          <b>{t('d3m.mocap.title')}</b>
          <button onClick={onClose} disabled={busy} aria-label={t('d3m.shot.close')}><IconClose size={16} /></button>
        </header>
        <div className="d3m-mocap-body">
          <div className="d3m-tabs">
            <button className={source === 'video' ? 'is-on' : ''} disabled={busy} onClick={() => setSource('video')}>{t('d3m.mocap.videoSource')}</button>
            <button className={source === 'camera' ? 'is-on' : ''} disabled={busy} onClick={() => void openCamera()}>{t('d3m.mocap.cameraSource')}</button>
          </div>
          <div className="d3m-mocap-stage">
            <video
              ref={video}
              muted
              playsInline
              autoPlay={source === 'camera'}
              controls={source === 'video' && !!file}
              onError={() => source === 'video' && file && fail(t('d3m.mocap.invalidVideo'))}
            />
            {!ready && <span>{t('d3m.mocap.sourceHint')}</span>}
          </div>
          {source === 'video' && <button className="d3m-mocap-pick" disabled={busy} onClick={() => void pickVideo()}>{t('d3m.mocap.chooseVideo')}</button>}
          {source === 'camera' && (
            <SliderRow label={t('d3m.mocap.length')} value={seconds} min={2} max={MOCAP_MAX_SECONDS} step={1} suffix="s" wide onChange={(v) => setSeconds(v)} />
          )}
          <div className="d3m-hint">{t('d3m.mocap.hint', MOCAP_MAX_SECONDS)}</div>
          {text && <div className={`d3m-mocap-status${status?.error ? ' is-error' : ''}`}>{busy && <span className="cr-spinner cr-spinner-sm" />}{text}</div>}
          <div className="d3m-mocap-actions">
            {busy && source === 'camera' && !promptId
              ? <button className="d3-primary" onClick={() => { stopped.current = true }}>{t('d3m.mocap.stop')}</button>
              : <button className="d3-primary" disabled={!ready || busy} onClick={() => void run()}>{t('d3m.mocap.start')}</button>}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
