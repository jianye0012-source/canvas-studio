import { useEffect, useRef, useState } from 'react'

import { BASIC, FACE, FACE_SLIDERS, type Choice } from '../appearance'
import { addMark, commitMarks, loadUploads, rememberUpload, STICKERS, useStudioMarks } from '../marks'
import { controlPhrases, sentence, type Values } from '../retouch'
import { apply, useSession } from '../session'
import { uploadFile } from '../../platform/gateway/api'
import { t } from '../../platform/i18n'
import { IconSpark, IconUpload } from '../../ui/icons'
import { StudioSlider } from './Slider'

const TABS = ['basic', 'face', 'marks'] as const

function Choices({ list, picked, onPick }: { list: Choice[]; picked: Record<string, string>; onPick: (id: string, o?: string) => void }) {
  return (
    <>
      {list.map((c) => (
        <section key={c.id} className="cr-cs-choice">
          <h4>{t(`cs.f.${c.id}`)}</h4>
          <div className="cr-cs-chips">
            {c.options.map((o) => <button key={o} className={picked[c.id] === o ? 'is-active' : ''} onClick={() => onPick(c.id, picked[c.id] === o ? undefined : o)}>{t(`cs.f.${c.id}.${o}`)}</button>)}
          </div>
        </section>
      ))}
    </>
  )
}

function Marks() {
  const { items, active, uploads } = useStudioMarks()
  const [uploading, setUploading] = useState(false)
  const [failed, setFailed] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const asset = items.find((m) => m.id === active)?.asset
  useEffect(() => { void loadUploads() }, [])
  const upload = async (f: File | undefined) => {
    if (!f) return
    setUploading(true)
    setFailed(false)
    try {
      const url = await uploadFile(f, f.name)
      await rememberUpload(url)
      addMark(url)
    } catch {
      setFailed(true)
    }
    setUploading(false)
  }
  return (
    <>
      <h4>{t('cs.f.tattooScar')}</h4>
      <div className="cr-p3s-stickers">
        {STICKERS.map((s) => <button key={s.id} aria-pressed={asset === s.asset} onClick={() => addMark(s.asset, s.scale)}><span><img src={s.asset} alt="" /></span>{t(`cs.f.mark.${s.id}`)}</button>)}
        {uploads.map((u) => <button key={u} aria-pressed={asset === u} onClick={() => addMark(u)}><span><img src={u} alt="" /></span>{t('cs.f.mark.custom')}</button>)}
        <button disabled={uploading} onClick={() => file.current?.click()}>
          <span className="is-upload">{uploading ? <i className="cr-spinner cr-spinner-sm" /> : <IconUpload size={14} />}</span>
          {t('cs.f.mark.custom')}
        </button>
      </div>
      {failed && <div className="cr-subj-error">{t('p3s.uploadFailed')}</div>}
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = '' }} />
    </>
  )
}

export function FeaturesPanel() {
  const busy = useSession((s) => s.busy)
  const marks = useStudioMarks()
  const [tab, setTab] = useState<typeof TABS[number]>('basic')
  const [picked, setPicked] = useState<Record<string, string>>({})
  const [values, setValues] = useState<Values>({})
  const pick = (id: string, o?: string) => setPicked(({ [id]: _, ...rest }) => (o ? { ...rest, [id]: o } : rest))
  const choicePrompt = (list: Choice[]) => list.filter((c) => picked[c.id]).map((c) => c.prompt(picked[c.id])).join(' ')
  const instruction = tab === 'basic' ? choicePrompt(BASIC) : [choicePrompt(FACE), sentence(controlPhrases(FACE_SLIDERS, values))].filter(Boolean).join(' ')
  const ready = tab === 'marks' ? marks.items.length > 0 && (marks.live || marks.flat) : !!instruction
  const run = () => {
    if (tab === 'marks') return void commitMarks()
    void apply(instruction)
    setPicked({})
    setValues({})
  }

  return (
    <div className="cr-cs-panel">
      <div className="cr-cs-tabs">
        {TABS.map((k) => <button key={k} className={k === tab ? 'is-active' : ''} onClick={() => setTab(k)}>{t(`cs.f.tab.${k}`)}</button>)}
      </div>
      <div className="cr-cs-scroll">
        {tab === 'basic' && <Choices list={BASIC} picked={picked} onPick={pick} />}
        {tab === 'face' && (
          <>
            <Choices list={FACE} picked={picked} onPick={pick} />
            {FACE_SLIDERS.map((c) => <StudioSlider key={c.key} label={t(`cs.f.${c.key}`)} min={c.min} value={values[c.key] ?? 0} onChange={(v) => setValues({ ...values, [c.key]: v })} />)}
          </>
        )}
        {tab === 'marks' && <Marks />}
      </div>
      <button className="cr-cs-go" disabled={busy || !ready} onClick={run}><IconSpark size={14} />{t('cs.generate')}</button>
    </div>
  )
}
