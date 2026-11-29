import { Fragment, useRef, useState } from 'react'

import { t } from '../../platform/i18n'
import { useSession } from '../session'
import { addVoice, bindVoice, patchState, stateOf, useVoices, type Subject, type VoiceDraft } from '../../library/library'
import { missingIn } from '../../generation/models'
import { VOICE_DESIGN } from '../../audio/speech'
import { blankSpec, designVoices, specReady, textLanguage } from '../../audio/voiceDesign'
import { voiceMeta, VoiceFields } from '../../audio/ui/VoiceDesign'
import { IconPause, IconPlay, IconSpark } from '../../ui/icons'

function SaveDraft({ subject, state, draft, onClose }: { subject: Subject; state: string | null; draft: VoiceDraft; onClose: () => void }) {
  const [name, setName] = useState(t('vd.aiResult'))
  const [spec, setSpec] = useState(() => ({ ...blankSpec(), language: draft.language, description: draft.prompt }))
  const [saving, setSaving] = useState(false)
  const save = async () => {
    setSaving(true)
    await bindVoice(subject.id, state, await addVoice(name.trim(), draft.audio, { ...voiceMeta(spec), designed: true }))
    onClose()
  }
  return (
    <div className="cr-vd-save">
      <input className="cr-vd-name" placeholder={t('vrec.namePlaceholder')} value={name} onChange={(e) => setName(e.target.value)} />
      <VoiceFields spec={spec} onChange={setSpec} />
      <div className="cr-vd-save-bar">
        <button disabled={saving} onClick={onClose}>{t('vd.cancel')}</button>
        <button className="is-primary" disabled={saving || !name.trim() || !specReady(spec)} onClick={() => void save()}>{t('cs.v.saveUse')}</button>
      </div>
    </div>
  )
}

const GENDERS: Record<string, string> = { female: '女性', male: '男性', neutral: '中性' }
const AGES: Record<string, string> = { child: '儿童', teen: '少年', young: '青年', middle: '中年', senior: '老年' }

const personaPrompt = (s: Subject, text: string) => [
  '请根据以下人设设计自然、清晰的中文音色。',
  s.name.trim() && `角色：${s.name.trim()}`,
  s.description.trim() && `人设：${s.description.trim()}`,
  GENDERS[s.attrs?.gender ?? ''] && `性别气质：${GENDERS[s.attrs!.gender!]}`,
  AGES[s.attrs?.age ?? ''] && `年龄气质：${AGES[s.attrs!.age!]}`,
  text && `音色要求：${text}`,
].filter(Boolean).join('\n')

export function VoiceAi({ subject }: { subject: Subject }) {
  const voices = useVoices((s) => s.voices)
  const state = useSession((s) => s.state)
  const look = stateOf(subject, state)
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  const audio = useRef<HTMLAudioElement>(null)
  const [missing] = missingIn(VOICE_DESIGN)
  const generate = async () => {
    setBusy(true)
    setError('')
    const text = prompt.trim()
    const description = personaPrompt(subject, text)
    const language = textLanguage(description)
    try {
      const [src] = await designVoices(description, language, 1)
      await patchState(subject.id, state, (x) => ({ voiceDrafts: [{ audio: src, prompt: text, language, created: Date.now() }, ...(x.voiceDrafts ?? [])] }))
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }
  const play = (src: string) => {
    const el = audio.current!
    if (playing === src) { el.pause(); return setPlaying(null) }
    el.src = src
    void el.play()
    setPlaying(src)
  }
  const drafts = look.voiceDrafts ?? []
  return (
    <div className="cr-cs-scroll">
      <textarea className="cr-vd-prompt" value={prompt} placeholder={t('vd.aiPlaceholder')} onChange={(e) => setPrompt(e.target.value)} />
      <button
        className="cr-cs-go"
        disabled={busy || !!missing}
        title={missing && t('models.notInstalled', missing)}
        onClick={() => void generate()}
      ><IconSpark size={14} />{t('vd.aiGenerate')}</button>
      {error && <div className="cr-subj-error">{t('vd.failed')} {error}</div>}
      <h4>{t('vd.history')}</h4>
      {busy && <div className="cr-cs-voice cr-cs-voice-busy"><span className="cr-cs-voice-icon"><span className="cr-spinner cr-spinner-sm" /></span><div>{t('vd.generating')}</div></div>}
      {!busy && !drafts.length && <div className="cr-side-empty">{t('vd.noHistory')}</div>}
      {drafts.map((d) => {
        const saved = voices.find((v) => v.audio === d.audio)
        const bound = !!saved && look.voice === saved.id
        return (
          <Fragment key={d.audio}>
            <div className={`cr-cs-voice${bound ? ' is-active' : ''}`}>
              <button className="cr-cs-voice-icon" title={t(playing === d.audio ? 'vd.pause' : 'vd.play')} onClick={() => play(d.audio)}>{playing === d.audio ? <IconPause /> : <IconPlay />}</button>
              <div><b>{saved?.name ?? t('vd.aiResult')}</b><small>{d.prompt || new Date(d.created).toLocaleString()}</small></div>
              <button
                className="cr-cs-voice-pick"
                onClick={() => (saved ? void bindVoice(subject.id, state, bound ? undefined : saved.id) : setOpen(open === d.audio ? null : d.audio))}
              >{t(saved ? (bound ? 'cs.v.unbind' : 'cs.v.use') : 'vd.save')}</button>
            </div>
            {open === d.audio && !saved && <SaveDraft subject={subject} state={state} draft={d} onClose={() => setOpen(null)} />}
          </Fragment>
        )
      })}
      <audio ref={audio} onEnded={() => setPlaying(null)} />
    </div>
  )
}
