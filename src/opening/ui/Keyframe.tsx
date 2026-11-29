import { useEffect, useRef, useState } from 'react'

import { grabFrame } from '../../tools/video/frames'
import { t } from '../../platform/i18n'
import { addVersion, useOpening } from '../store'
import { toast } from '../../ui/Toast'
import { FrameTrack } from './FrameTrack'

const BOX = { w: 550, h: 400 }
const WIDE = { w: 691, h: 461 }

export function Keyframe({ width, height }: { width: number; height: number }) {
  const { video, duration, keyframeSec, title, recapture } = useOpening()
  const again = recapture !== null
  const ref = useRef<HTMLVideoElement>(null)
  const [busy, setBusy] = useState(false)
  const [hover, setHover] = useState(false)
  const box = again ? WIDE : BOX
  const k = width > 0 && height > 0 ? Math.min(box.w / width, box.h / height) : 1
  useEffect(() => {
    const v = ref.current
    if (v && Math.abs(v.currentTime - keyframeSec) > 0.04) v.currentTime = keyframeSec
  }, [keyframeSec])
  const capture = async () => {
    setBusy(true)
    try {
      const { url } = await grabFrame(video, 'current', keyframeSec)
      addVersion({ source: 'keyframe', kind: 'image', url, origin: keyframeSec })
      useOpening.setState({ step: 'editor', recapture: null })
    } catch (e) {
      toast(e instanceof Error ? e.message : t('op.captureFailed'), true)
    } finally {
      setBusy(false)
    }
  }
  const track = <FrameTrack src={video} duration={duration} at={keyframeSec} onSeek={(s) => useOpening.setState({ keyframeSec: s })} label={t('op.keyframeDragHint')} />
  return (
    <div className={`cr-op-keyframe${again ? ' is-again' : ''}`}>
      <div className="cr-op-keyframe-head">
        <h1>{t(again ? 'op.recaptureTitle' : 'op.keyframeTitle')}</h1>
        <p>{t(again ? 'op.recaptureSubtitle' : 'op.keyframeSubtitle')}</p>
      </div>
      <div className="cr-op-keyframe-body">
        <div className="cr-op-keyframe-video" style={width > 0 ? { width: width * k + 8, height: height * k + 8 } : { width: box.w + 8, height: box.h + 8 }}>
          <video ref={ref} src={video} muted playsInline preload="auto" />
          {hover && <div className="cr-op-keyframe-hint"><span>{t('op.keyframeDragHint')}</span></div>}
          {!again && <div className="cr-op-keyframe-track" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>{track}</div>}
        </div>
        {again && <div className="cr-op-keyframe-under" style={{ width: width * k + 8 }} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>{track}</div>}
        {!again && (
          <div className="cr-op-title-input">
            <input value={title} maxLength={60} placeholder={t('op.titlePlaceholder')} onChange={(e) => useOpening.setState({ title: e.target.value })} />
          </div>
        )}
      </div>
      <button className="cr-op-primary" disabled={busy || !video} onClick={() => void capture()}>
        {busy ? <span className="cr-spinner cr-spinner-sm" /> : t(again ? 'op.recaptureConfirm' : 'op.enterDesign')}
      </button>
    </div>
  )
}
