import { useEffect, useRef, useState } from 'react'

import { copyRole, createCharacter, fallbackName, running, useCreation, type CreateInput } from '../create'
import { t } from '../../platform/i18n'
import { useLibrary, type Subject } from '../../library/library'
import { copyToLibrary, isBuiltin, loadCast, useCast } from '../../library/builtinCast'
import { recentFirst } from '../../library/recent'
import { useReel } from '../../canvas/store'
import { IconChevronRight, IconCopy, IconSpark, IconUpload } from '../../ui/icons'
import '../../styles/charstudio.css'

function CreationProgress() {
  const { stage, percent, job, error } = useCreation()
  const progress = useReel((s) => (job ? s.progress[job] : undefined))
  if (stage === 'failed') return <div className="cr-subj-error">{t('p3s.createFailed')} {error}</div>
  if (!running(stage)) return null
  const shown = stage === 'generating' && progress !== undefined ? 36 + Math.round(54 * progress) : percent
  return <div className="cr-p3s-progress"><i className="cr-spinner cr-spinner-sm" /><span>{t(`p3s.stage.${stage}`)}</span><b>{shown}%</b></div>
}

export function CreateRole({ onOpen }: { onOpen: (id: string) => void }) {
  const subjects = recentFirst(useLibrary((s) => s.subjects).filter((s) => s.kind === 'character'))
  const cast = useCast((s) => s.cast)
  const busy = useCreation((s) => running(s.stage))
  const [prompt, setPrompt] = useState('')
  const [file, setFile] = useState<{ file: File; url: string } | null>(null)
  const [note, setNote] = useState('')
  const [authorized, setAuthorized] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => () => { if (file) URL.revokeObjectURL(file.url) }, [file])
  useEffect(() => { void loadCast() }, [])
  const start = async (part: CreateInput) => {
    const id = await createCharacter(part)
    if (id) onOpen(id)
  }
  const pick = (f: File | undefined) => {
    if (f?.type.startsWith('image/')) setFile({ file: f, url: URL.createObjectURL(f) })
  }
  const copy = async (s: Subject) => onOpen(await (isBuiltin(s.id) ? copyToLibrary(s) : copyRole(s)))
  return (
    <div className="cr-p3s-create">
      <header>
        <b>{t('chars.create')}</b>
        <small>{t('p3s.createHint')}</small>
      </header>
      <CreationProgress />
      <div className="cr-p3s-cards">
        <section>
          <i className="cr-p3s-card-icon"><IconSpark size={18} /></i>
          <h3>{t('p3s.fromPrompt')}</h3>
          <p>{t('p3s.fromPromptHint')}</p>
          <textarea value={prompt} placeholder={t('p3s.promptPlaceholder')} onChange={(e) => setPrompt(e.target.value)} />
          <button
            className="cr-chars-primary"
            disabled={busy || !prompt.trim()}
            onClick={() => void start({ fallback: fallbackName(prompt), prompt, description: prompt.trim() })}
          >{t('p3s.generateRole')}</button>
        </section>
        <section>
          <i className="cr-p3s-card-icon"><IconUpload size={18} /></i>
          <h3>{t('shell.importCharacter')}</h3>
          <p>{t('p3s.importHint')}</p>
          <button className="cr-p3s-drop" onClick={() => input.current?.click()}>
            {file ? <img src={file.url} alt="" /> : <><IconUpload size={22} />{t('p3s.pickImage')}</>}
          </button>
          <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
          <textarea className="is-short" value={note} placeholder={t('p3s.importNote')} onChange={(e) => setNote(e.target.value)} />
          <label className="cr-p3s-auth"><input type="checkbox" checked={authorized} onChange={(e) => setAuthorized(e.target.checked)} /><span>{t('p3s.authorization')}</span></label>
          <button
            className="cr-chars-primary"
            disabled={busy || !file || !authorized}
            onClick={() => file && void start({ fallback: file.file.name.replace(/\.[^.]+$/, '') || t('p2.newRole'), prompt: note, description: note.trim(), image: file.file })}
          >{t('p3s.importCreate')}</button>
        </section>
        <section>
          <i className="cr-p3s-card-icon"><IconCopy size={18} /></i>
          <h3>{t('p3s.quickCreate')}</h3>
          <p>{t('p3s.quickCreateHint')}</p>
          <div className="cr-p3s-roles">
            {[...subjects, ...cast].map((s) => (
              <button key={s.id} disabled={busy} onClick={() => void copy(s)}>
                <img src={s.image} alt="" />
                <span><b>{s.name}</b><small>{isBuiltin(s.id) ? t('cast.title') : t('p3s.version', s.version ?? 1)}</small></span>
                <IconChevronRight size={14} />
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
