import { useEffect, useRef, useState } from 'react'

import { uploadFile } from '../../platform/gateway/api'
import { t } from '../../platform/i18n'
import { useSession } from '../session'
import { addVoice, bindVoice, loadVoices, stateOf, useVoices, voiceSample, type Subject, type Voice } from '../../library/library'
import { VOICES } from '../../generation/models'
import { cleanSample } from '../../audio/voiceClone'
import { VoiceRecorder, type Sample } from '../../audio/ui/VoiceRecorder'
import { IconAudio, IconPause, IconPlay, IconSearch, IconUpload } from '../../ui/icons'
import { toast } from '../../ui/Toast'
import { VoiceAi } from './VoiceAi'
import { VoiceTone } from './VoiceTone'

const TABS = ['library', 'mine', 'ai', 'clone'] as const
const LANGS: Record<string, string> = { z: 'zh', a: 'en', b: 'en', j: 'ja' }

interface Card { id: string; name: string; tags: string[]; audio?: string }

const cardOf = (v: Voice): Card => ({ id: v.id, name: v.name, tags: [v.lang, v.gender].filter((x): x is string => !!x), audio: v.audio })

export function VoicePanel({ subject }: { subject: Subject }) {
  const voices = useVoices((s) => s.voices)
  const state = useSession((s) => s.state)
  const bound = stateOf(subject, state).voice
  const [tab, setTab] = useState<typeof TABS[number]>('library')
  const [query, setQuery] = useState('')
  const [gender, setGender] = useState('all')
  const [playing, setPlaying] = useState<string | null>(null)
  const [sample, setSample] = useState<Sample | null>(null)
  const [denoise, setDenoise] = useState(true)
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const audio = useRef<HTMLAudioElement>(null)
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => { void loadVoices() }, [])
  useEffect(() => { if (!bound) void bindVoice(subject.id, state, VOICES[0]) }, [subject.id, state])
  const library: Card[] = [
    ...VOICES.map((v) => ({ id: v, name: t(`voice.${v}`), tags: [LANGS[v[0]], v[1] === 'f' ? 'female' : 'male'], audio: voiceSample(v) })),
    ...voices.filter((v) => v.builtin).map(cardOf),
  ]
  const mine: Card[] = voices.filter((v) => !v.builtin).map(cardOf)
  const q = query.trim().toLowerCase()
  const cards = tab === 'library' ? library.filter((c) => c.name.toLowerCase().includes(q) && (gender === 'all' || c.tags.includes(gender))) : mine.filter((c) => c.name.toLowerCase().includes(q))
  const play = (c: Card) => {
    const el = audio.current!
    if (playing === c.id) { el.pause(); return setPlaying(null) }
    el.src = c.audio!
    void el.play()
    setPlaying(c.id)
  }
  const upload = async (f: File | undefined) => {
    if (!f) return
    setSample({ url: await uploadFile(f, f.name), name: f.name, size: f.size })
    setName((n) => n || f.name.replace(/\.[^.]+$/, ''))
  }
  const saveClone = async () => {
    setSaving(true)
    try {
      await bindVoice(subject.id, state, await addVoice(name.trim() || t('voice.clone'), denoise ? await cleanSample(sample!.url) : sample!.url))
      setSample(null)
      setName('')
      setTab('mine')
    } catch (e) {
      toast(`${t('vrec.cloneFailed')} ${(e as Error).message}`, true)
    }
    setSaving(false)
  }

  return (
    <div className="cr-cs-panel">
      <div className="cr-cs-tabs">
        {TABS.map((k) => <button key={k} className={k === tab ? 'is-active' : ''} onClick={() => setTab(k)}>{t(`cs.v.tab.${k}`)}</button>)}
      </div>
      {tab === 'ai' ? <><VoiceAi subject={subject} /><VoiceTone subject={subject} /></> : tab === 'clone' ? (
        <div className="cr-cs-scroll">
          <VoiceRecorder sample={sample} onSample={setSample} denoise={denoise} onDenoise={setDenoise} />
          <div className="cr-side-empty">{t('cs.v.cloneHint')}</div>
          <button className="cr-chars-ghost" onClick={() => file.current?.click()}><IconUpload size={14} />{t('cs.v.upload')}</button>
          <input ref={file} type="file" accept="audio/*" hidden onChange={(e) => void upload(e.target.files?.[0])} />
          {sample && <input className="cr-side-search" placeholder={t('cs.v.name')} value={name} onChange={(e) => setName(e.target.value)} />}
          <button className="cr-cs-go" disabled={!sample || saving} onClick={() => void saveClone()}>{t(saving ? 'vrec.cleaning' : 'cs.v.saveUse')}</button>
        </div>
      ) : (
        <>
          <label className="cr-cs-vsearch"><IconSearch /><input placeholder={t('cs.v.filter')} value={query} onChange={(e) => setQuery(e.target.value)} /></label>
          {tab === 'library' && (
            <div className="cr-cs-chips">
              {['all', 'female', 'male'].map((g) => <button key={g} className={g === gender ? 'is-active' : ''} onClick={() => setGender(g)}>{t(`voice.tag.${g}`)}</button>)}
            </div>
          )}
          <div className="cr-cs-scroll">
            {cards.length === 0 && <div className="cr-side-empty">{t(tab === 'mine' ? 'cs.v.emptyMine' : 'cs.v.emptyMatch')}</div>}
            {cards.map((c) => {
              const on = bound === c.id
              return (
                <div key={c.id} className={`cr-cs-voice${on ? ' is-active' : ''}`}>
                  {c.audio
                    ? <button className="cr-cs-voice-icon" title={t('voice.preview')} onClick={() => play(c)}>{playing === c.id ? <IconPause /> : <IconPlay />}</button>
                    : <span className="cr-cs-voice-icon"><IconAudio size={16} /></span>}
                  <div><b>{c.name}</b><small>{c.tags.map((x) => t(`voice.tag.${x}`)).join(' · ') || t('voice.cloneDesc')}</small></div>
                  <button className="cr-cs-voice-pick" onClick={() => void bindVoice(subject.id, state, on ? undefined : c.id)}>{t(on ? 'cs.v.unbind' : 'cs.v.use')}</button>
                </div>
              )
            })}
          </div>
          <VoiceTone subject={subject} />
        </>
      )}
      <audio ref={audio} onEnded={() => setPlaying(null)} />
    </div>
  )
}
