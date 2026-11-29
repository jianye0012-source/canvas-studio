import { useRef, useState } from 'react'

import { queuePrompt, waitForFiles } from '../../platform/gateway/queue'
import { EMOTIONS, speechGraph } from '../../generation/generate'
import { t } from '../../platform/i18n'
import { useSession } from '../session'
import { patchState, stateOf, useVoices, voiceTone, type Subject, type VoiceStyle } from '../../library/library'
import { cloneModel, missingIn } from '../../generation/models'
import { defaultSettings } from '../../generation/settings'
import { PITCH } from '../../audio/speech'
import { tasksOf } from '../../generation/ops'
import { IconPlay } from '../../ui/icons'
import { StudioSlider } from './Slider'
import '../../styles/charstudio.css'

const DEFAULT_STABILITY = 0.75
const DEFAULT_INTENSITY = 0.5

export function VoiceTone({ subject }: { subject: Subject }) {
  const state = useSession((s) => s.state)
  const look = stateOf(subject, state)
  const clone = useVoices((s) => s.voices.find((v) => v.id === look.voice))
  const style = look.voiceStyle ?? {}
  const [busy, setBusy] = useState(false)
  const [sample, setSample] = useState<string | null>(null)
  const [error, setError] = useState('')
  const audio = useRef<HTMLAudioElement>(null)
  const set = (next: VoiceStyle) => void patchState(subject.id, state, (x) => ({ voiceStyle: { ...x.voiceStyle, ...next } }))
  const preview = async () => {
    setBusy(true)
    setError('')
    try {
      const settings = { ...defaultSettings('audio'), voice: clone ? undefined : look.voice, ...voiceTone(style, !!clone) }
      const built = await speechGraph(clone ? cloneModel() : '@speech', t('cs.v.previewLine'), settings, clone?.audio)
      const [src] = await waitForFiles(await queuePrompt(tasksOf(built)[0]))
      setSample(src)
      setTimeout(() => void audio.current?.play())
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }
  if (!look.voice) return null
  return (
    <div className="cr-cs-tone">
      <StudioSlider label={t('cs.v.speed')} min={50} max={200} value={Math.round((style.speed ?? 1) * 100)} onChange={(v) => set({ speed: v / 100 })} />
      {!missingIn(PITCH).length && <StudioSlider label={t('tone.pitch')} min={-12} max={12} value={style.pitch ?? 0} onChange={(pitch) => set({ pitch })} />}
      {clone ? (
        <>
          <StudioSlider label={t('tone.stability')} min={0} max={100} value={Math.round((style.stability ?? DEFAULT_STABILITY) * 100)} onChange={(v) => set({ stability: v / 100 })} />
          <h5>{t('cs.v.emotion')}</h5>
          <div className="cr-cs-chips">
            {EMOTIONS.map((e) => (
              <button key={e} className={style.emotion === e ? 'is-active' : ''} onClick={() => set({ emotion: style.emotion === e ? undefined : e })}>
                {t(`cs.v.emo.${e}`)}
              </button>
            ))}
          </div>
          {style.emotion && (
            <StudioSlider
              label={t('cs.v.intensity')}
              min={0}
              max={140}
              value={Math.round((style.intensity ?? DEFAULT_INTENSITY) * 100)}
              onChange={(v) => set({ intensity: v / 100 })}
            />
          )}
        </>
      ) : <div className="cr-side-empty">{t('cs.v.emotionNeedsClone')}</div>}
      <div className="cr-cs-tone-play">
        <button className="cr-chars-ghost" disabled={busy} onClick={() => void preview()}>{busy ? t('cs.v.generating') : <><IconPlay size={14} />{t('cs.v.preview')}</>}</button>
        {sample && <audio ref={audio} src={sample} controls />}
      </div>
      {error && <div className="cr-subj-error">{t('cs.v.previewFailed')} {error}</div>}
    </div>
  )
}
