import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../../platform/i18n'
import { addVoice } from '../../library/library'
import { currentOutput, useReel, type ReelNode } from '../../canvas/store'
import { isSpeech } from '../../generation/models'
import { cloneSample } from '../voiceClone'
import { blankSpec, specReady } from '../voiceDesign'
import { IconBack, IconClose, IconPause, IconPlay } from '../../ui/icons'
import { toast } from '../../ui/Toast'
import { voiceMeta, VoiceFields } from './VoiceDesign'
import { VoiceRecorder, type Sample } from './VoiceRecorder'

/**
 * Audio a voice can be cloned from: voice-over results, voices split out of a mix, and audio the user brought in (uploads,
 * recordings). Generated music and sound effects, and other split stems, are left out.
 */
export function speechClip(n: ReelNode): boolean {
  if (n.type !== 'audio' || !currentOutput(n) || n.data.clips) return false
  const { op, genKey, model } = n.data
  if (op) return op.type === 'separate' && op.stem === 'vocals'
  return !genKey || isSpeech(model)
}

/** Clip lengths in seconds, read from the files. */
function useSeconds(urls: string[]): Record<string, number> {
  const [seconds, setSeconds] = useState<Record<string, number>>({})
  const key = urls.join('|')
  useEffect(() => {
    for (const url of urls) {
      const a = new Audio()
      a.preload = 'metadata'
      a.onloadedmetadata = () => setSeconds((s) => ({ ...s, [url]: a.duration }))
      a.src = url
    }
  }, [key])
  return seconds
}

function CanvasClips({ onPick }: { onPick: (s: Sample) => void }) {
  const clips = useReel((s) => s.nodes).filter(speechClip)
  const seconds = useSeconds(clips.map((n) => currentOutput(n)!))
  if (!clips.length) return null
  // clips of the same name are told apart by their length and the node that made them
  const label = (n: ReelNode) => {
    const s = seconds[currentOutput(n)!]
    const same = clips.filter((c) => c.data.name === n.data.name).length > 1
    return [n.data.name, Number.isFinite(s) ? `${s.toFixed(1)}s` : '', same ? n.id.slice(-4) : ''].filter(Boolean).join(' · ')
  }
  return (
    <label className="cr-vrec-clip">
      {t('vrec.fromCanvas')}
      <select value="" onChange={(e) => { const n = clips.find((c) => c.id === e.target.value)!; onPick({ url: currentOutput(n)!, name: n.data.name }) }}>
        <option value="" disabled>{t('vrec.pickClip')}</option>
        {clips.map((n) => <option key={n.id} value={n.id}>{label(n)}</option>)}
      </select>
    </label>
  )
}

/** Below this level (dBFS, RMS) a demo is taken as silent: the clone did not catch a voice. */
const SILENT_DB = -45

async function loudnessDb(url: string): Promise<number> {
  const buf = await (await fetch(url)).arrayBuffer()
  const audio = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(buf)
  const data = audio.getChannelData(0)
  let sum = 0
  for (const v of data) sum += v * v
  return 10 * Math.log10(Math.max(1e-12, sum / Math.max(1, data.length)))
}

export function CloneVoiceDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [step, setStep] = useState<'record' | 'register'>('record')
  const [sample, setSample] = useState<Sample | null>(null)
  const [denoise, setDenoise] = useState(true)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ audio: string; demo: string; silent?: boolean } | null>(null)
  const [name, setName] = useState('')
  const [spec, setSpec] = useState(blankSpec)
  const [playing, setPlaying] = useState(false)
  const audio = useRef<HTMLAudioElement>(null)
  const generate = async () => {
    if (busy) return
    if (!sample) return toast(t('vrec.recordFirst'))
    setBusy(true)
    try {
      const made = await cloneSample(sample.url, denoise, t('vrec.demoLine'))
      const silent = await loudnessDb(made.demo).then((db) => db < SILENT_DB, () => false)
      setResult({ ...made, silent })
      setStep('register')
    } catch (e) {
      toast(`${t('vrec.cloneFailed')} ${(e as Error).message}`, true)
    }
    setBusy(false)
  }
  const create = async () => {
    setBusy(true)
    await addVoice(name.trim(), result!.audio, voiceMeta(spec))
    onSaved()
  }
  const play = () => {
    const el = audio.current!
    if (playing) { el.pause(); return setPlaying(false) }
    void el.play()
    setPlaying(true)
  }
  const back = () => {
    audio.current?.pause()
    setPlaying(false)
    setStep('record')
  }
  return createPortal(
    <div className="cr-dialog-mask" onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') onClose() }}>
      <div className="cr-dialog cr-vrec-dialog" tabIndex={-1}>
        <header>
          {step === 'register' && <button aria-label={t('vrec.back')} onClick={back}><IconBack /></button>}
          <span>{t(step === 'register' ? 'vrec.register' : 'vrec.title')}</span>
          <button aria-label={t('vrec.close')} onClick={onClose}><IconClose size={16} /></button>
        </header>
        {step === 'record' ? (
          <>
            <VoiceRecorder sample={sample} onSample={setSample} denoise={denoise} onDenoise={setDenoise} />
            <CanvasClips onPick={setSample} />
          </>
        ) : (
          <div className="cr-vrec-register">
            <h5>{t('vrec.result')}</h5>
            <div className="cr-vrec-sample">
              <button className="cr-vrec-play" aria-label={t(playing ? 'vrec.pause' : 'vrec.play')} onClick={play}>{playing ? <IconPause size={10} /> : <IconPlay size={10} />}</button>
              <div><b>{t('vrec.preview')}</b></div>
            </div>
            <audio ref={audio} src={result!.demo} onEnded={() => setPlaying(false)} />
            {result!.silent && <div className="cr-tp-note is-error">{t('vrec.silent')}</div>}
            <h5>{t('vrec.name')}<i>*</i></h5>
            <input autoFocus placeholder={t('vrec.namePlaceholder')} value={name} onChange={(e) => setName(e.target.value)} />
            <VoiceFields spec={spec} onChange={setSpec} />
          </div>
        )}
        <footer className="cr-vrec-foot">
          {step === 'record'
            ? <button className="cr-vrec-go" aria-disabled={!sample || busy} onClick={() => void generate()}>{t(busy ? 'vrec.generating' : 'vrec.generate')}</button>
            : <button className="cr-vrec-go" disabled={!name.trim() || !specReady(spec) || busy || !!result?.silent} onClick={() => void create()}>{t(busy ? 'vrec.creating' : 'vrec.create')}</button>}
        </footer>
      </div>
    </div>,
    document.body,
  )
}
