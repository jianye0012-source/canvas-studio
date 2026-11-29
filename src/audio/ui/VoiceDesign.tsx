import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../../platform/i18n'
import { addVoice } from '../../library/library'
import { ACCENTS, AGES, blankSpec, describeVoice, designVoices, GENDERS, LANG_CODES, LANGUAGES, specReady, type VoiceSpec } from '../voiceDesign'
import { IconClose, IconPause, IconPlay, IconSpark } from '../../ui/icons'
import '../../styles/audio.css'

export const voiceMeta = (s: VoiceSpec) => ({ lang: LANG_CODES[s.language], gender: s.gender, desc: s.description.trim() || undefined })

export function VoiceFields({ spec, onChange }: { spec: VoiceSpec; onChange: (s: VoiceSpec) => void }) {
  const set = (part: Partial<VoiceSpec>) => onChange({ ...spec, ...part })
  const accents = ACCENTS[spec.language] ?? []
  return (
    <div className="cr-vd-fields">
      <label><span>{t('vd.language')}<i>*</i></span>
        <select value={spec.language} onChange={(e) => set({ language: e.target.value, accent: '' })}>
          {LANGUAGES.map((l) => <option key={l} value={l}>{t(`vd.lang.${l}`)}</option>)}
        </select>
      </label>
      <label><span>{t('vd.accent')}</span>
        <select value={spec.accent} disabled={!accents.length} onChange={(e) => set({ accent: e.target.value })}>
          <option value="">{t('vd.accentAny')}</option>
          {accents.map((a) => <option key={a} value={a}>{t(`vd.accent.${a}`)}</option>)}
        </select>
      </label>
      <label><span>{t('vd.gender')}<i>*</i></span>
        <select value={spec.gender} onChange={(e) => set({ gender: e.target.value })}>
          <option value="" disabled>{t('vd.selectGender')}</option>
          {GENDERS.map((g) => <option key={g} value={g}>{t(`vd.gender.${g}`)}</option>)}
        </select>
      </label>
      <label><span>{t('vd.age')}<i>*</i></span>
        <select value={spec.age} onChange={(e) => set({ age: e.target.value })}>
          {AGES.map((a) => <option key={a} value={a}>{t(`vd.age.${a}`)}</option>)}
        </select>
      </label>
      <label className="cr-vd-wide"><span>{t('vd.description')}</span>
        <textarea value={spec.description} placeholder={t('vd.descriptionPlaceholder')} onChange={(e) => set({ description: e.target.value })} />
      </label>
    </div>
  )
}

export function DesignVoiceDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [spec, setSpec] = useState(blankSpec)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [samples, setSamples] = useState<string[]>([])
  const [picked, setPicked] = useState(0)
  const [playing, setPlaying] = useState<string | null>(null)
  const [name, setName] = useState('')
  const audio = useRef<HTMLAudioElement>(null)
  const generate = async () => {
    setBusy(true)
    setError('')
    try {
      setSamples(await designVoices(describeVoice(spec), spec.language, 3))
      setPicked(0)
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }
  const save = async () => {
    setBusy(true)
    await addVoice(name.trim(), samples[picked], { ...voiceMeta(spec), designed: true })
    onSaved()
  }
  const play = (src: string) => {
    const el = audio.current!
    if (playing === src) { el.pause(); return setPlaying(null) }
    el.src = src
    void el.play()
    setPlaying(src)
  }
  return createPortal(
    <div className="cr-dialog-mask" onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') onClose() }}>
      <div className="cr-dialog cr-vrec-dialog" tabIndex={-1}>
        <header>
          <span>{t('vd.designNew')}</span>
          <button aria-label={t('vrec.close')} onClick={onClose}><IconClose size={16} /></button>
        </header>
        <div className="cr-vd">
          <VoiceFields spec={spec} onChange={setSpec} />
          {error && <div className="cr-subj-error">{t('vd.failed')} {error}</div>}
          {samples.length > 0 && (
            <>
              <h5>{t('vd.result')}</h5>
              <div className="cr-vrec-samples">
                {samples.map((src, i) => (
                  <div key={src} className={`cr-vrec-sample cr-vd-sample${i === picked ? ' is-active' : ''}`} onClick={() => setPicked(i)}>
                    <button
                      className="cr-vrec-play"
                      aria-label={t(playing === src ? 'vd.pause' : 'vd.play')}
                      onClick={(e) => { e.stopPropagation(); play(src) }}
                    >
                      {playing === src ? <IconPause size={10} /> : <IconPlay size={10} />}
                    </button>
                    <div><b>{t('vd.sample', i + 1)}</b></div>
                  </div>
                ))}
              </div>
              <h5>{t('vrec.name')}<i>*</i></h5>
              <input className="cr-vd-name" placeholder={t('vrec.namePlaceholder')} value={name} onChange={(e) => setName(e.target.value)} />
            </>
          )}
        </div>
        <footer className="cr-vrec-foot">
          <button className={samples.length ? 'cr-vd-again' : 'cr-vrec-go'} disabled={busy || !specReady(spec)} onClick={() => void generate()}>
            {busy ? <span className="cr-spinner cr-spinner-sm" /> : <IconSpark size={14} />}{t(busy ? 'vd.generating' : samples.length ? 'vd.again' : 'vd.generate')}
          </button>
          {samples.length > 0 && <button className="cr-vrec-go" disabled={busy || !name.trim()} onClick={() => void save()}>{t('vd.saveVoice')}</button>}
        </footer>
        <audio ref={audio} onEnded={() => setPlaying(null)} />
      </div>
    </div>,
    document.body,
  )
}
