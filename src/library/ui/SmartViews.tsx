import { useEffect, useState } from 'react'

import { t } from '../../platform/i18n'
import { completeViews, loadViewPrefs, useViewPrefs, VIEW_IDS, viewPrompts, type ViewId } from '../subjectViews'
import { IconCheck, IconRefresh, IconSliders, IconSpark } from '../../ui/icons'
import { ViewPicker } from './ViewPicker'
import '../../styles/library.css'

interface Props { main: string; room: number; start: Promise<string[]> | null; onPick: (views: string[]) => void; onClose: () => void }

const shown = (views: ViewId[]) => VIEW_IDS.filter((v) => views.includes(v))

export function SmartViews({ main, room, start, onPick, onClose }: Props) {
  const prefs = useViewPrefs()
  const [job, setJob] = useState(start)
  const [names, setNames] = useState<ViewId[]>(shown(prefs.views))
  const [views, setViews] = useState<string[]>([])
  const [chosen, setChosen] = useState<string[]>([])
  const [busy, setBusy] = useState(!!start)
  const [error, setError] = useState('')
  const [setup, setSetup] = useState(!start)
  useEffect(() => { void loadViewPrefs().then((p) => setNames(shown(p.views))) }, [])
  useEffect(() => {
    if (!job) return
    let live = true
    setBusy(true)
    setError('')
    setChosen([])
    job.then((v) => { if (live) setViews(v) }, (e: Error) => { if (live) setError(e.message) }).finally(() => { if (live) setBusy(false) })
    return () => { live = false }
  }, [job])
  const run = () => {
    setNames(shown(prefs.views))
    setSetup(false)
    setJob(completeViews(main, viewPrompts(prefs)))
  }
  const toggle = (v: string) => setChosen(chosen.includes(v) ? chosen.filter((x) => x !== v) : chosen.length < room ? [...chosen, v] : chosen)
  return (
    <div className="cr-subj-views">
      <header>
        <b>{t('subj.smartTitle')}</b>
        <small>{t('subj.smartHint', Math.min(names.length, room))}</small>
        <button className={setup ? 'is-on' : ''} onClick={() => setSetup(!setup)}><IconSliders size={14} />{t('subj.viewsSetup')}</button>
      </header>
      {setup && <ViewPicker />}
      <div className="cr-subj-views-grid">
        <figure><img src={main} /><figcaption>{t('subj.mainRef')}</figcaption></figure>
        {busy && names.map((v) => <figure key={v} className="is-busy"><span>{t('subj.completing')}</span></figure>)}
        {!busy && views.map((v, i) => (
          <figure key={v} className={chosen.includes(v) ? 'is-on' : ''} onClick={() => toggle(v)}>
            <img src={v} />
            <i className="cr-lib-check">{chosen.includes(v) && <IconCheck size={12} />}</i>
            <figcaption>{names[i] ? t(`subj.viewName.${names[i]}`) : t('subj.view', i + 1)}</figcaption>
          </figure>
        ))}
      </div>
      {error && <div className="cr-subj-error">{t('subj.smartFailed')} {error}</div>}
      <footer>
        {job
          ? <button disabled={busy || !prefs.views.length} onClick={run}><IconRefresh size={14} />{t('subj.regenerate')}</button>
          : <button disabled={!prefs.views.length} title={prefs.views.length ? undefined : t('subj.viewsNone')} onClick={run}><IconSpark size={14} />{t('subj.generateViews')}</button>}
        <span className="cr-gen-fill" />
        <button onClick={onClose}>{t('ask.cancel')}</button>
        <button className="is-primary" disabled={!chosen.length} onClick={() => onPick(chosen)}>{t('subj.useViews')}</button>
      </footer>
    </div>
  )
}
