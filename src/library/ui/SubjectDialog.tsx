import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { loadProviders, useBot } from '../../agent/bot'
import { t } from '../../platform/i18n'
import { addSubject, loadHistory, loadVoices, updateSubject, useHistory, useVoices, type Subject, type SubjectKind } from '../library'
import type { SubjectPrefill } from '../assets'
import { ask as askLlm } from '../../platform/llm'
import { openVideo, seek, uploadCanvas } from '../../platform/media'
import { fill } from '../../platform/prompt'
import describe from '../prompts/describe.md?raw'
import { VOICES } from '../../generation/models'
import { completeViews } from '../subjectViews'
import { ask } from '../../ui/ask'
import { pickFiles } from '../../ui/files'
import { IconClose, IconHistory, IconSliders, IconSpark, IconUpload, IconVideo } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { toast } from '../../ui/Toast'
import { ErrorNotice } from '../../ui/AgentSettingsLink'
import { useEscape } from '../../ui/escape'
import { SmartViews } from './SmartViews'
import '../../styles/library.css'
import '../../styles/script.css'

const MIN_IMAGES = 2
const MAX_IMAGES = 4
const NAME_MAX = 20
const DESC_MAX = 100
const VIDEO_SECONDS: [number, number] = [3, 8]
const KINDS: SubjectKind[] = ['none', 'character', 'scene', 'prop', 'effect', 'other']
export const DESCRIBE = fill(describe)

async function captureFrame(src: string): Promise<string> {
  const v = await openVideo(src, 'data')
  await seek(v, Math.min(0.5, v.duration / 2))
  const c = document.createElement('canvas')
  c.width = v.videoWidth
  c.height = v.videoHeight
  c.getContext('2d')!.drawImage(v, 0, 0)
  return uploadCanvas(c, 'subject-frame.png')
}

function HistoryPick({ onPick }: { onPick: (src: string) => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const images = useHistory((s) => s.entries).filter((e) => e.kind === 'image').slice(0, 60)
  return (
    <>
      <button ref={ref} onClick={() => { void loadHistory(); setOpen(!open) }}><IconHistory size={14} />{t('subj.history')}</button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-subj-history">
        {!images.length && <div className="cr-lib-menu-empty">{t('subj.noHistory')}</div>}
        {images.map((e) => <button key={e.src} onClick={() => { setOpen(false); onPick(e.src) }}><img src={e.src} loading="lazy" /></button>)}
      </Popover>
    </>
  )
}

async function videoNotice(src: string) {
  const secs = await openVideo(src).then((el) => el.duration, () => NaN)
  if (!Number.isFinite(secs)) return t('subj.videoUnreadable')
  return secs < VIDEO_SECONDS[0] || secs > VIDEO_SECONDS[1] ? t('subj.videoRange', ...VIDEO_SECONDS) : ''
}

export function SubjectDialog({ subject, prefill, onClose }: { subject?: Subject; prefill?: SubjectPrefill; onClose: () => void }) {
  const voices = useVoices((s) => s.voices)
  const [images, setImages] = useState<string[]>(subject ? [subject.image, ...(subject.angles ?? [])].filter((x) => !subject.video || x !== subject.image) : prefill?.images ?? [])
  const [video, setVideo] = useState(subject?.video)
  const [name, setName] = useState(subject?.name ?? '')
  const [description, setDescription] = useState(subject?.description ?? '')
  const [kind, setKind] = useState<SubjectKind>(subject?.kind ?? 'none')
  const [voice, setVoice] = useState(subject?.voice ?? '')
  const [describing, setDescribing] = useState(false)
  const agentOff = useBot((s) => s.enabled === false)
  const [views, setViews] = useState<Promise<string[]> | null | 'setup'>(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<string | Error>('')
  useEffect(() => {
    void loadVoices()
    loadProviders().catch(() => {})
  }, [])
  useEffect(() => {
    if (!prefill?.video) return
    let gone = false
    void videoNotice(prefill.video).then((why) => {
      if (gone) return
      setNotice(why)
      if (!why) setVideo(prefill.video)
    })
    return () => { gone = true }
  }, [prefill])

  const addImages = (list: string[]) => {
    setNotice(images.length + list.length > MAX_IMAGES ? t('subj.maxImages', MAX_IMAGES) : '')
    setImages([...images, ...list].slice(0, MAX_IMAGES))
  }
  const removeImage = async (src: string) => {
    if (await ask({ title: t('subj.removeImage'), message: t('subj.removeImageHint'), confirm: t('shell.delete'), danger: true })) setImages(images.filter((x) => x !== src))
  }
  const addVideo = async () => {
    const [v] = await pickFiles('video/mp4,video/quicktime', false)
    if (!v) return
    const why = await videoNotice(v.url)
    setNotice(why)
    if (!why) setVideo(v.url)
  }
  const describe = async () => {
    setDescribing(true)
    try {
      setDescription((await askLlm(DESCRIBE, 'You describe reference images precisely.', images)).trim().slice(0, DESC_MAX))
    } catch (e) {
      setNotice(e as Error)
    }
    setDescribing(false)
  }
  const close = async () => {
    if (!saving && await ask({ title: t('subj.exitTitle'), message: t('subj.exitHint'), confirm: t('subj.exit') })) onClose()
  }
  useEscape(() => void close())
  const save = async () => {
    setSaving(true)
    try {
      const image = images[0] ?? await captureFrame(video!)
      const part = { name: name.trim(), kind, description: description.trim(), image, angles: images.slice(1), video, voice: voice || undefined }
      if (subject) await updateSubject(subject.id, (s) => ({ ...s, ...part }))
      else await addSubject(part)
      toast(t(subject ? 'subj.updated' : 'subj.created'))
      onClose()
    } catch (e) {
      setNotice(`${t('subj.saveFailed')} ${(e as Error).message}`)
      setSaving(false)
    }
  }
  const ready = !!name.trim() && !!description.trim() && (images.length >= MIN_IMAGES || !!video) && !saving

  return createPortal(
    <div className="cr-dialog-mask" onPointerDown={(e) => { if (e.target === e.currentTarget) void close() }}>
      <div className="cr-dialog cr-subj">
        <header>{t(subject ? 'subj.editTitle' : 'subj.createTitle')}<button onClick={() => void close()}><IconClose size={16} /></button></header>
        <div className="cr-subj-body">
          {!video && (
            <section>
              <h4>{t(images.length ? 'subj.addAngle' : 'subj.addImage')}</h4>
              <p className="cr-subj-hint">{t('subj.imageHint')}</p>
              <div className="cr-subj-slots">
                {images.map((src, i) => (
                  <figure key={src}>
                    <img src={src} />
                    {i === 0 && <figcaption>{t('subj.mainRef')}</figcaption>}
                    <button className="cr-subj-x" title={t('home.delete')} onClick={() => void removeImage(src)}><IconClose size={12} /></button>
                  </figure>
                ))}
                {images.length < MAX_IMAGES && (
                  <div className="cr-subj-add">
                    {images.length < MIN_IMAGES && <i className="cr-p2-required">*</i>}
                    <button onClick={() => void pickFiles('image/jpeg,image/png,image/webp', true).then((l) => addImages(l.map((p) => p.url)))}><IconUpload size={14} />{t('subj.upload')}</button>
                    <HistoryPick onPick={(src) => addImages([src])} />
                  </div>
                )}
              </div>
              {images.length > 0 && images.length < MAX_IMAGES && !views && (
                <div className="cr-subj-smart-row">
                  <button className="cr-subj-smart" onClick={() => setViews(completeViews(images[0]))}><IconSpark size={14} />{t('subj.smartComplete')}</button>
                  <button className="cr-subj-smart" title={t('subj.viewsSetup')} onClick={() => setViews('setup')}><IconSliders size={14} /></button>
                </div>
              )}
              {views && (
                <SmartViews main={images[0]} room={MAX_IMAGES - images.length} start={views === 'setup' ? null : views}
                  onPick={(list) => { addImages(list); setViews(null) }} onClose={() => setViews(null)} />
              )}
            </section>
          )}
          {!images.length && !video && <div className="cr-subj-or"><span>{t('subj.or')}</span></div>}
          {!images.length && (
            <section>
              <h4>{t('subj.addVideo')}</h4>
              <p className="cr-subj-hint">{t('subj.videoHint', ...VIDEO_SECONDS)}</p>
              {video
                ? (
                  <figure className="cr-subj-video">
                    <video src={video} controls />
                    <button className="cr-subj-x" title={t('home.delete')} onClick={() => setVideo(undefined)}><IconClose size={12} /></button>
                  </figure>
                )
                : <div className="cr-subj-add"><button onClick={() => void addVideo()}><IconVideo size={14} />{t('subj.upload')}</button></div>}
            </section>
          )}
          <label className="cr-subj-field">
            <span>{t('subj.name')}</span>
            <input maxLength={NAME_MAX} placeholder={t('subj.namePlaceholder')} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="cr-subj-field">
            <span>
              {t('subj.desc')}
              <button disabled={!images.length || describing} title={agentOff ? t('llm.agentOff') : undefined} onClick={() => void describe()}>
                <IconSpark size={12} />{t(describing ? 'subj.describing' : 'subj.smartGenerate')}
              </button>
            </span>
            <textarea maxLength={DESC_MAX} placeholder={t('subj.descPlaceholder')} value={description} onChange={(e) => setDescription(e.target.value.slice(0, DESC_MAX))} />
          </div>
          <div className="cr-subj-field">
            <span>{t('subj.tag')}</span>
            <div className="cr-subj-kinds">
              {KINDS.map((k) => <button key={k} className={k === kind ? 'is-active' : ''} onClick={() => setKind(k)}>{t(`library.kind.${k}`)}</button>)}
            </div>
          </div>
          <label className="cr-subj-field" title={t('p2.voicePersonOnly')}>
            <span>{t('subj.voice')}</span>
            <select value={voice} onChange={(e) => setVoice(e.target.value)}>
              <option value="">{t('subj.noVoice')}</option>
              {VOICES.map((v) => <option key={v} value={v}>{t(`voice.${v}`)}</option>)}
              {voices.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
          </label>
        </div>
        <footer className="cr-subj-foot">
          {notice && <ErrorNotice error={notice} className="cr-subj-error" />}
          <span className="cr-gen-fill" />
          <button onClick={() => void close()}>{t('ask.cancel')}</button>
          <button className="is-primary" disabled={!ready} onClick={() => void save()}>{t(saving ? 'subj.saving' : subject ? 'subj.update' : 'subj.create')}</button>
        </footer>
      </div>
    </div>,
    document.body,
  )
}
