import { useState } from 'react'

import { useBot } from '../bot'
import { transcribeAudio } from '../../audio/transcribe'
import { uploadFile } from '../../platform/gateway/api'
import { t } from '../../platform/i18n'
import { IconCheck, IconClose, IconMic } from '../../ui/icons'
import { useMic } from '../../ui/useMic'
import '../../styles/agent.css'

const MIN_MS = 800

const transcribe = async (blob: Blob, name: string) => transcribeAudio(await uploadFile(blob, name))

const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`

export function VoiceInput({ onError }: { onError: (message: string) => void }) {
  const [transcribing, setTranscribing] = useState(false)
  const mic = useMic((blob, ms) => {
    if (ms < MIN_MS) return onError(t('agent.voice.tooShort'))
    setTranscribing(true)
    transcribe(blob, `voice-${Date.now()}.webm`).then((text) => {
      if (!text) return onError(t('agent.voice.empty'))
      const draft = useBot.getState().draft
      useBot.setState({ draft: draft ? `${draft} ${text}` : text })
    }, (e) => onError(`${t('agent.voice.failed')} (${e instanceof Error ? e.message : String(e)})`)).finally(() => setTranscribing(false))
  })
  const start = async () => {
    onError('')
    const error = await mic.start()
    if (error) onError(t(error === 'unsupported' ? 'agent.voice.unsupported' : 'agent.voice.denied'))
  }
  if (transcribing) return <span className="cr-voice is-busy"><span className="cr-spinner cr-spinner-xs" />{t('agent.voice.transcribing')}</span>
  if (mic.recording) {
    return (
      <span className="cr-voice">
        <button title={t('agent.voice.cancel')} onClick={() => mic.stop(false)}><IconClose size={14} /></button>
        <i />{clock(mic.elapsed)}
        <button className="is-confirm" title={t('agent.voice.confirm')} onClick={() => mic.stop(true)}><IconCheck size={14} /></button>
      </span>
    )
  }
  return <button className="cr-gen-icon" title={t('agent.voice.start')} aria-label={t('agent.voice.start')} onClick={() => void start()}><IconMic /></button>
}
