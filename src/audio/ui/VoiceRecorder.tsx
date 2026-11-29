import { useEffect, useRef, useState } from 'react'

import { uploadFile } from '../../platform/gateway/api'
import { t } from '../../platform/i18n'
import { missingIn } from '../../generation/models'
import { DENOISE } from '../speech'
import { IconHelp, IconMic, IconPause, IconPlay, IconRefresh, IconTrash } from '../../ui/icons'
import { toast } from '../../ui/Toast'
import { useMic } from '../../ui/useMic'
import '../../styles/audio.css'

export interface Sample { url: string; name: string; size?: number; seconds?: number }

const MIN_MS = 10000
const MAX_MS = 60000
const PROMPTS = 10
const MIC = { echoCancellation: true, noiseSuppression: false, channelCount: 1 }

const two = (n: number) => String(n).padStart(2, '0')
const clock = (ms: number) => `${two(Math.floor(ms / 60000))}:${two(Math.floor(ms / 1000) % 60)}`

function Meter({ analyser }: { analyser: AnalyserNode }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    const data = new Uint8Array(analyser.fftSize)
    const levels: number[] = []
    let last = 0
    let frame = 0
    const draw = (now: number) => {
      analyser.getByteTimeDomainData(data)
      let sum = 0
      for (const v of data) sum += ((v - 128) / 128) ** 2
      if (now - last >= 50) {
        levels.push(Math.min(1, 4 * Math.sqrt(sum / data.length)))
        if (levels.length > canvas.width / 4) levels.shift()
        last = now
      }
      const { width, height } = canvas
      ctx.clearRect(0, 0, width, height)
      ctx.fillStyle = getComputedStyle(canvas).color
      ctx.fillRect(0, Math.floor(height / 2), width, 1)
      const x = width - 4 * levels.length
      levels.forEach((v, i) => {
        if (v < 0.08) return
        const bar = Math.max(1, v * height * 0.9)
        ctx.fillRect(x + 4 * i, (height - bar) / 2, 2, bar)
      })
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [analyser])
  return <canvas ref={ref} className="cr-vrec-wave" width={148} height={14} aria-label={t('vrec.waveform')} />
}

export function VoiceRecorder({ sample, onSample, denoise, onDenoise }: { sample: Sample | null; onSample: (s: Sample | null) => void; denoise: boolean; onDenoise: (on: boolean) => void }) {
  const [prompt, setPrompt] = useState(() => Math.floor(Math.random() * PROMPTS))
  const [saving, setSaving] = useState(false)
  const [playing, setPlaying] = useState(false)
  const audio = useRef<HTMLAudioElement>(null)
  const [cleaner] = missingIn(DENOISE)
  useEffect(() => { if (cleaner && denoise) onDenoise(false) }, [cleaner, denoise])
  const save = async (blob: Blob, seconds: number) => {
    const name = `voice-clone-${Date.now()}.webm`
    setSaving(true)
    try {
      onSample({ url: await uploadFile(blob, name), name, size: blob.size, seconds })
      toast(t('vrec.uploaded'))
    } catch {
      toast(t('vrec.uploadFailed'), true)
    }
    setSaving(false)
  }
  const mic = useMic((blob, ms) => {
    if (ms < MIN_MS) return toast(t('vrec.duration'), true)
    if (!blob.size) return toast(t('vrec.empty'), true)
    void save(blob, Math.round(ms / 1000))
  }, MIC)
  useEffect(() => { if (mic.elapsed >= MAX_MS) mic.stop(true) }, [mic.elapsed])
  const short = mic.recording && mic.elapsed < MIN_MS
  const press = async () => {
    if (saving) return
    if (mic.recording) return short ? toast(t('vrec.range')) : mic.stop(true)
    audio.current!.pause()
    setPlaying(false)
    const error = await mic.start()
    if (error) toast(t(`vrec.${error}`), true)
  }
  const play = () => {
    const el = audio.current!
    if (playing) { el.pause(); return setPlaying(false) }
    el.src = sample!.url
    void el.play()
    setPlaying(true)
  }
  const remove = () => {
    audio.current!.pause()
    setPlaying(false)
    onSample(null)
  }
  return (
    <div className="cr-vrec">
      <div className="cr-vrec-head">
        <span>{t('vrec.hint')}</span>
        <button onClick={() => setPrompt((p) => (p + 1 + Math.floor(Math.random() * (PROMPTS - 1))) % PROMPTS)}><IconRefresh size={14} />{t('vrec.refresh')}</button>
      </div>
      <div className="cr-vrec-stage">
        <p><span>{t('vrec.read')}</span>{t(`vrec.prompt${prompt + 1}`)}</p>
        <button
          className="cr-vrec-btn"
          aria-disabled={saving || short}
          aria-label={t(mic.recording ? (short ? 'vrec.recording' : 'vrec.stop') : 'vrec.start')}
          title={t(mic.recording ? (short ? 'vrec.recording' : 'vrec.stop') : 'vrec.start')}
          onClick={() => void press()}
        >
          {mic.recording && mic.analyser
            ? <><span className="cr-vrec-time">{clock(mic.elapsed)}</span><Meter analyser={mic.analyser} /><span className="cr-vrec-pause"><IconPause size={10} /></span></>
            : <IconMic size={24} />}
        </button>
        <small>{t(saving ? 'vrec.saving' : sample ? 'vrec.reRecord' : 'vrec.consent')}</small>
      </div>
      {sample && (
        <div className="cr-vrec-samples">
          <div className="cr-vrec-row">
            <span>{t('vrec.samples')}</span>
            <label className="cr-vrec-denoise" title={cleaner && t('models.notInstalled', cleaner)}>
              <span className="cr-vrec-help" title={t('vrec.denoiseTip')} aria-label={t('vrec.denoiseAbout')}><IconHelp size={14} /></span>
              {t('vrec.denoise')}
              <input type="checkbox" role="switch" checked={denoise} disabled={!!cleaner} onChange={(e) => onDenoise(e.target.checked)} />
            </label>
          </div>
          <div className="cr-vrec-sample">
            <button className="cr-vrec-play" aria-label={t(playing ? 'vrec.pause' : 'vrec.play')} onClick={play}>{playing ? <IconPause size={10} /> : <IconPlay size={10} />}</button>
            <div>
              <b>{sample.name}{sample.size !== undefined && ` - ${(sample.size / 1048576).toFixed(2)} MB`}</b>
              {sample.seconds !== undefined && <small>{`${Math.floor(sample.seconds / 60)}'${two(sample.seconds % 60)}"`}</small>}
            </div>
            <button
              className="cr-vrec-del"
              disabled={mic.recording}
              title={t(mic.recording ? 'vrec.noDelete' : 'vrec.delete')}
              aria-label={t('vrec.delete')}
              onClick={remove}
            ><IconTrash size={14} /></button>
          </div>
        </div>
      )}
      <audio ref={audio} onEnded={() => setPlaying(false)} />
    </div>
  )
}
