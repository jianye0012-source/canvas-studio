import { useEffect, useRef, useState, type ComponentType } from 'react'

import { ASSET_KINDS, queueAssets, type AssetKind } from '../assets'
import { clearMarks, prepareSurface, useStudioMarks } from '../marks'
import { cancel, openSession, save, saveAsNew, step, useSession } from '../session'
import { t } from '../../platform/i18n'
import { stateOf, updateSubject, useLibrary, useVoices, type Subject } from '../../library/library'
import { VOICES } from '../../generation/models'
import { useProgress } from '../../generation/progress'
import { IconBack, IconCheck, IconClose, IconRedo, IconUndo } from '../../ui/icons'
import { IconCompare, IconFullBody, IconHalfBody } from './icons'
import { MarkLayer } from './MarkLayer'
import { MarkPreview } from './MarkPreview'
import { SECTIONS, type Section } from './sections'
import { StatesList } from './StatesList'
import '../../styles/charstudio.css'

interface Props {
  subject: Subject
  state: string | null
  onBack: () => void
  onClose: () => void
  onInsert: (s: Subject, state: string | null, pending: AssetKind[]) => void
}

export function CharStudioEditor({ subject, state: initial, onBack, onClose, onInsert }: Props) {
  const live = useLibrary((s) => s.subjects.find((x) => x.id === subject.id)) ?? subject
  const { history, index, busy, job, error, state } = useSession()
  const progress = useProgress((s) => (job ? s[job] : undefined))
  const [section, setSection] = useState<Section>(SECTIONS[0].id)
  const [full, setFull] = useState(!SECTIONS[0].half)
  const [comparing, setComparing] = useState(false)
  const [saveMenu, setSaveMenu] = useState<'save' | 'insert' | null>(null)
  const [assets, setAssets] = useState(true)
  const [ratio, setRatio] = useState(3 / 4)
  const [name, setName] = useState(subject.name)
  const savedName = useRef(subject.name)
  const marks = useStudioMarks((s) => s.items.length)
  const flat = useStudioMarks((s) => s.flat)
  const previewing = useStudioMarks((s) => s.live)
  useEffect(() => openSession(subject, initial ?? subject.defaultState ?? null), [subject.id])
  useEffect(clearMarks, [subject.id, state])
  const image = comparing ? history[0] : history[index]
  const features = section === 'features'
  const placing = features && !comparing && !busy
  useEffect(() => { if (features && marks && image) prepareSurface(image) }, [features, marks, image])
  const Panel: ComponentType<{ subject: Subject }> = SECTIONS.find((s) => s.id === section)!.Panel
  const commitName = () => {
    const next = name.trim()
    if (!next || next === savedName.current) return setName(savedName.current)
    savedName.current = next
    void updateSubject(subject.id, (s) => ({ ...s, name: next }))
  }
  const stateName = live.states?.find((x) => x.id === state)?.name
  const voiceId = stateOf(live, state).voice
  const voice = useVoices((s) => s.voices.find((v) => v.id === voiceId)?.name) ?? (voiceId && VOICES.includes(voiceId) ? t(`voice.${voiceId}`) : null)
  const finish = async (mode: 'replace' | 'new', insert: boolean) => {
    setSaveMenu(null)
    const changed = mode === 'replace' ? await save() : []
    const target = mode === 'replace' ? live.id : await saveAsNew(t('p2.roleCopy', live.name))
    const saved = useLibrary.getState().subjects.find((x) => x.id === target)
    if (!saved) return
    const at = mode === 'replace' ? state : null
    const sheets = stateOf(saved, at).sheets
    const pending = assets ? (mode === 'replace' ? changed : ASSET_KINDS.filter((k) => !sheets?.[k])) : []
    if (insert) onInsert(saved, at, pending)
    if (pending.length) void queueAssets(saved.id, at, pending)
  }
  const menu = (insert: boolean) => (
    <div className="cr-cs-menu" role="menu">
      <button role="menuitem" onClick={() => void finish('replace', insert)}>{t('p2.updateRole')}</button>
      <button role="menuitem" onClick={() => void finish('new', insert)}>{t('p2.saveNewRole')}</button>
    </div>
  )

  return (
    <div className="cr-cs">
      <header className="cr-cs-head">
        <button className="cr-chars-icon" title={t('chars.back')} onClick={onBack}><IconBack /></button>
        <span className="cr-gen-fill" />
        <button className="cr-chars-icon" title={t('chars.close')} onClick={onClose}><IconClose size={16} /></button>
      </header>
      <div className="cr-cs-main">
        <aside className="cr-cs-left">
          <input
            className="cr-cs-name"
            value={name}
            aria-label={t('cs.roleName')}
            onChange={(e) => setName(e.target.value)}
            onBlur={commitName}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
          />
          <div className="cr-cs-meta">{stateName ?? t('cs.state.default')}{voice ? ` · ${voice}` : ''}</div>
          <nav className="cr-cs-nav">
            {SECTIONS.map(({ id, Icon, half }) => (
              <button key={id} className={id === section ? 'is-active' : ''} onClick={() => { setSection(id); setFull(!half) }}><Icon />{t(`cs.section.${id}`)}</button>
            ))}
          </nav>
          <StatesList subject={live} />
          <div className="cr-cs-history">
            <button title={t('cs.undo')} disabled={busy || index === 0} onClick={() => step(-1)}><IconUndo /></button>
            <button title={t('cs.redo')} disabled={busy || index >= history.length - 1} onClick={() => step(1)}><IconRedo /></button>
            <i />
            <button
              title={t('cs.holdCompare')}
              disabled={index === 0}
              onPointerDown={() => setComparing(true)}
              onPointerUp={() => setComparing(false)}
              onPointerLeave={() => setComparing(false)}
            ><IconCompare /></button>
          </div>
        </aside>
        <main className={`cr-cs-stage${full ? '' : ' is-half'}`} onPointerDown={() => useStudioMarks.setState({ active: null })}>
          {image && (
            <div className="cr-p3s-frame" style={{ aspectRatio: ratio }}>
              <img src={image} alt="" onLoad={(e) => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)} />
              {placing && !flat && <MarkPreview />}
              {placing && (previewing || flat) && <MarkLayer />}
            </div>
          )}
          {comparing && <span className="cr-cs-badge">{t('cs.original')}</span>}
          {features && marks > 0 && flat && <span className="cr-p3s-flat">{t('p3s.flatFallback')}</span>}
          {placing && marks > 0 && !previewing && !flat && <div className="cr-cs-busy"><i className="cr-spinner cr-spinner-sm" /><span>{t('p4s.previewLoading')}</span></div>}
          {busy && (
            <div className="cr-cs-busy">
              <span>{t('cs.generating')}{progress !== undefined ? ` ${Math.round(progress * 100)}%` : ''}</span>
              {job && <button onClick={cancel}>{t('cs.cancel')}</button>}
            </div>
          )}
          {error && <div className="cr-cs-error">{error}</div>}
          <div className="cr-cs-view">
            <button className={full ? '' : 'is-active'} title={t('cs.halfBody')} onClick={() => setFull(false)}><IconHalfBody /></button>
            <i />
            <button className={full ? 'is-active' : ''} title={t('cs.fullBody')} onClick={() => setFull(true)}><IconFullBody /></button>
          </div>
        </main>
        <aside className="cr-cs-right"><Panel subject={live} /></aside>
      </div>
      <footer className="cr-cs-foot">
        <label className="cr-p3s-assets">
          <input type="checkbox" checked={assets} disabled={busy} onChange={(e) => setAssets(e.target.checked)} />
          <span>{assets && <IconCheck size={12} />}</span>
          {t('p3s.assetsOnSave')}
        </label>
        <div className="cr-cs-save">
          <button className="cr-chars-ghost" disabled={busy} onClick={() => (live.fresh ? void finish('replace', false) : setSaveMenu(saveMenu === 'save' ? null : 'save'))}>{t('cs.save')}</button>
          {saveMenu === 'save' && menu(false)}
        </div>
        <div className="cr-cs-save">
          <button
            className="cr-chars-primary"
            disabled={busy}
            onClick={() => (live.fresh ? void finish('replace', true) : setSaveMenu(saveMenu === 'insert' ? null : 'insert'))}
          >{t('cs.saveAndInsert')}</button>
          {saveMenu === 'insert' && menu(true)}
        </div>
      </footer>
    </div>
  )
}
