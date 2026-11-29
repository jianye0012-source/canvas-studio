import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { create } from 'zustand'

import { readPref, writePref } from '../../platform/gateway/userStore'
import { t } from '../../platform/i18n'
import { loadVoices, removeVoice, renameVoice, useVoices, voiceSample, type Voice as SavedVoice } from '../../library/library'
import { confirmDelete } from '../../ui/ask'
import { isClone, cloneModel, missingIn, modelOf, modelsFor, VOICES } from '../../generation/models'
import { gatherInputs, voiceReference } from '../../generation/generate'
import type { Voice } from '../../script/script'
import { VOICE_DESIGN } from '../speech'
import { currentOutput, upstream, useReel, type NodeOf } from '../../canvas/store'
import { IconAudio, IconClose, IconMic, IconPause, IconPencil, IconPlay, IconSearch, IconSpark, IconTrash } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { CloneVoiceDialog } from './CloneVoice'
import { IconFilter, IconStar, IconStarFilled } from '../../generation/ui/icons'
import { DesignVoiceDialog } from './VoiceDesign'
import { checkKokoro, kokoroMumbles, readsInstead, speechLang, standInVoice, useKokoroReads } from '../speechSupport'
import { plainText } from '../../generation/plainText'
import '../../styles/audio.css'

const FAVS = 'voice-favs'
const useFavs = create<{ ids: string[] }>(() => ({ ids: [] }))

async function toggleFav(id: string) {
  const { ids } = useFavs.getState()
  const next = ids.includes(id) ? ids.filter((x) => x !== id) : [id, ...ids]
  useFavs.setState({ ids: next })
  await writePref(FAVS, next)
}

const LANGS: Record<string, string> = { z: 'zh', a: 'en', b: 'en', j: 'ja' }
const TABS = ['library', 'mine', 'favs'] as const
const FILTERS = { lang: ['all', 'zh', 'en', 'ja'], gender: ['all', 'female', 'male'] }

interface Card { id: string; name: string; lang?: string; gender?: string; audio?: string; preview?: string; desc?: string; designed?: boolean; builtin?: boolean }

const cardOf = ({ id, name, audio, lang, gender, desc, designed, builtin }: SavedVoice): Card => ({ id, name, audio, preview: audio, lang, gender, desc, designed, builtin })

const speakerCards = (): Card[] => VOICES.map((v) => ({ id: v, name: t(`voice.${v}`), lang: LANGS[v[0]], gender: v[1] === 'f' ? 'female' : 'male', preview: voiceSample(v) }))

export const voiceLabel = (v: Voice) => (v.voiceRef ? useVoices.getState().voices.find((x) => x.audio === v.voiceRef)?.name ?? t('voice.clone') : t(`voice.${v.voice ?? VOICES[0]}`))

/** The audio node connected to a clone model: its clip is the voice to clone, ahead of any voice picked in the dialog. */
const linkedVoice = (node: NodeOf<'audio'>) => upstream(node.id).find((n) => n.type === 'audio' && currentOutput(n))

function voiceName(node: NodeOf<'audio'>): string {
  const { voiceRef, voice } = node.data.settings
  if (!isClone(node.data.model)) return voiceLabel({ voice })
  const linked = linkedVoice(node)
  if (linked) return t('voice.refOf', linked.data.name)
  return voiceRef ? t('voice.refOf', voiceLabel({ voiceRef })) : t('voice.needRef')
}

function Filter({ value, onChange }: { value: { lang: string; gender: string }; onChange: (v: { lang: string; gender: string }) => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <button ref={ref} className={`cr-voice-tool${value.lang !== 'all' || value.gender !== 'all' ? ' is-on' : ''}`} onClick={() => setOpen(!open)}><IconFilter />{t('voice.filter')}</button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} placement="bottom" className="cr-settings cr-voice-filter">
        {(['lang', 'gender'] as const).map((k) => (
          <section key={k}>
            <h4>{t(`voice.filter.${k}`)}</h4>
            <div className="cr-opt-row">
              {FILTERS[k].map((v) => <button key={v} className={value[k] === v ? 'is-active' : ''} onClick={() => onChange({ ...value, [k]: v })}>{t(`voice.tag.${v}`)}</button>)}
            </div>
          </section>
        ))}
      </Popover>
    </>
  )
}

/**
 * Picks a voice. With a clone model (`clone`) only voices with a recording can be the reference: the system speakers have none, so
 * picking one switches the node to Kokoro, as their button says; `linked` names a connected audio node, which is the reference then.
 */
export function VoiceDialog({ value, onPick, onClose, clone = false, linked }: { value: Voice; onPick: (v: Voice) => void; onClose: () => void; clone?: boolean; linked?: string }) {
  const voices = useVoices((v) => v.voices)
  const favs = useFavs((s) => s.ids)
  const [tab, setTab] = useState<typeof TABS[number]>('library')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState({ lang: 'all', gender: 'all' })
  const [renaming, setRenaming] = useState<string | null>(null)
  const [form, setForm] = useState<'clone' | 'design' | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  const audio = useRef<HTMLAudioElement>(null)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.focus(); void loadVoices(); void readPref<string[]>(FAVS, []).then((ids) => useFavs.setState({ ids })) }, [])
  const mine = voices.filter((v) => !v.builtin).map(cardOf)
  const [designMissing] = missingIn(VOICE_DESIGN)
  const saved = () => { setForm(null); setTab('mine') }
  const library = [...speakerCards(), ...voices.filter((v) => v.builtin).map(cardOf)]
  const cards = (tab === 'library' ? library : tab === 'mine' ? mine : [...library, ...mine].filter((c) => favs.includes(c.id)))
    .filter((c) => c.name.toLowerCase().includes(query.trim().toLowerCase()))
    // a voice whose language or gender is not known shows under every choice of that filter
    .filter((c) => (filter.lang === 'all' || !c.lang || c.lang === filter.lang) && (filter.gender === 'all' || !c.gender || c.gender === filter.gender))
  const current = linked ? undefined : value.voiceRef ? voices.find((v) => v.audio === value.voiceRef)?.id : clone ? undefined : value.voice ?? VOICES[0]
  const choose = (c: Card) => {
    onPick(c.audio ? { voiceRef: c.audio } : { voice: c.id })
    onClose()
  }
  const play = (c: Card) => {
    const el = audio.current!
    if (playing === c.id) { el.pause(); return setPlaying(null) }
    el.src = c.preview!
    void el.play()
    setPlaying(c.id)
  }
  return createPortal(
    <div className="cr-dialog-mask" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }}>
      <div ref={box} tabIndex={-1} className="cr-dialog cr-voice-dialog">
        <header>{t('voice.title')}<button onClick={onClose}><IconClose size={16} /></button></header>
        <div className="cr-voice-bar">
          <div className="cr-voice-tabs">
            {TABS.map((k) => <button key={k} className={k === tab ? 'is-active' : ''} onClick={() => setTab(k)}>{t(`voice.tab.${k}`)}</button>)}
          </div>
          <span className="cr-gen-fill" />
          <button
            className={`cr-voice-clone-btn${form === 'design' ? ' is-on' : ''}`}
            disabled={!!designMissing}
            title={designMissing && t('models.notInstalled', designMissing)}
            onClick={() => setForm('design')}
          ><IconSpark />{t('vd.designNew')}</button>
          <button className={`cr-voice-clone-btn${form === 'clone' ? ' is-on' : ''}`} onClick={() => setForm('clone')}><IconMic />{t('voice.cloneNew')}</button>
          <label className="cr-voice-search"><IconSearch /><input placeholder={t('voice.search')} value={query} onChange={(e) => setQuery(e.target.value)} /></label>
          <Filter value={filter} onChange={setFilter} />
        </div>
        {clone && <div className="cr-voice-note">{linked ? t('voice.linkedRef', linked) : t('voice.cloneHint')}</div>}
        {form === 'clone' && <CloneVoiceDialog onClose={() => setForm(null)} onSaved={saved} />}
        {form === 'design' && <DesignVoiceDialog onClose={() => setForm(null)} onSaved={saved} />}
        <div className="cr-voice-list">
          {cards.length === 0 && <div className="cr-side-empty">{t(tab === 'mine' ? 'voice.emptyMine' : tab === 'favs' ? 'voice.emptyFavs' : 'voice.emptyMatch')}</div>}
          {cards.map((c) => (
            <div key={c.id} className={`cr-voice-card${c.id === current ? ' is-active' : ''}`}>
              {c.preview
                ? <button className="cr-voice-icon" title={t('voice.preview')} onClick={() => play(c)}>{playing === c.id ? <IconPause /> : <IconPlay />}</button>
                : <span className="cr-voice-icon"><IconAudio /></span>}
              <div className="cr-voice-text">{renaming === c.id
                ? <input className="cr-voice-rename" autoFocus defaultValue={c.name} aria-label={t('voice.rename')}
                    onBlur={(e) => { const name = e.target.value.trim(); setRenaming(null); if (name && name !== c.name) void renameVoice(c.id, name) }}
                    onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = c.name; e.currentTarget.blur() } }} />
                : <b>{c.name}</b>}<small>{c.desc ?? (c.audio ? t('voice.cloneDesc', modelOf(cloneModel())!.label) : t(`voice.desc.${c.id}`))}</small></div>
              {c.audio && <span className="cr-voice-tag">{t(c.builtin ? 'voice.builtinTag' : c.designed ? 'vd.designTag' : 'vrec.cloneTag')}</span>}
              {c.lang && <span className="cr-voice-tag">{c.lang}</span>}
              {c.gender && <span className="cr-voice-tag">{t(`voice.tag.${c.gender}`)}</span>}
              <button
                className="cr-voice-pick"
                title={clone && !c.audio ? t('voice.noRecording') : ''}
                onClick={() => choose(c)}
              >{t(c.id === current ? 'voice.selected' : clone && !c.audio ? 'voice.useKokoro' : 'voice.select')}</button>
              <button
                className={`cr-voice-star${favs.includes(c.id) ? ' is-on' : ''}`}
                title={t('voice.fav')}
                onClick={() => void toggleFav(c.id)}
              >{favs.includes(c.id) ? <IconStarFilled /> : <IconStar />}</button>
              {c.audio && !c.builtin && <button className="cr-voice-star" title={t('voice.rename')} onClick={() => setRenaming(c.id)}><IconPencil /></button>}
              {c.audio && !c.builtin && <button className="cr-voice-star" title={t('home.delete')} onClick={() => void confirmDelete(c.name).then((ok) => (ok ? removeVoice(c.id) : undefined))}><IconTrash /></button>}
            </div>
          ))}
        </div>
        <audio ref={audio} onEnded={() => setPlaying(null)} />
      </div>
    </div>,
    document.body,
  )
}

export function VoiceButton({ node }: { node: NodeOf<'audio'> }) {
  const [open, setOpen] = useState(false)
  const voices = useVoices((v) => v.voices)
  useReel((s) => s.edges)
  useKokoroReads()
  useEffect(() => { void loadVoices(); void checkKokoro() }, [])
  const clone = isClone(node.data.model)
  const needsRef = clone && !voiceReference(node, gatherInputs(node))
  const s = node.data.settings
  const pick = (v: Voice) => useReel.getState().patch(node.id, v.voiceRef
    ? { model: clone ? node.data.model : cloneModel(), settings: { ...s, voiceRef: v.voiceRef } }
    : { model: modelsFor('audio').some((m) => m.id === '@speech') ? '@speech' : node.data.model, settings: { ...s, voice: v.voice, voiceRef: undefined } })
  const text = plainText(node.data.prompt)
  const lang = node.data.model === '@speech' && kokoroMumbles(text) ? speechLang(text) : null
  const standIn = lang ? standInVoice(voices, lang, s.voice) : undefined
  const reader = readsInstead(node.data.model, text)
  return (
    <>
      <button
        className={`cr-gen-pick${needsRef ? ' cr-gen-pick-warn' : ''}`}
        title={needsRef ? t('filler.needRef', modelOf(node.data.model)?.label ?? '') : standIn ? t('voice.standInWhy', modelOf(cloneModel())?.label ?? '') : t('voice.switch')}
        onClick={() => setOpen(true)}
      ><IconAudio size={16} />{standIn ? t('voice.standIn', standIn.name) : voiceName(node)}</button>
      {standIn && <small className="cr-voice-standin" title={t('voice.standInWhy', modelOf(cloneModel())?.label ?? '')}>{t('voice.standInNote')}</small>}
      {reader && <small className="cr-voice-standin" title={t('voice.readsInsteadWhy', modelOf(node.data.model)?.label ?? '', modelOf(reader)?.label ?? '')}>{t('voice.readsInstead', modelOf(reader)?.label ?? '')}</small>}
      {open && <VoiceDialog value={clone ? s : { voice: s.voice }} clone={clone} linked={clone ? linkedVoice(node)?.data.name : undefined} onPick={pick} onClose={() => setOpen(false)} />}
    </>
  )
}
