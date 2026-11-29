import { t } from '../../platform/i18n'
import { toast } from '../../ui/Toast'
import { saveViewPrefs, useViewPrefs, VIEW_IDS, viewDefault, viewPrompt, type ViewId } from '../subjectViews'
import '../../styles/library.css'

const keep = (p: Promise<unknown>) => void p.catch((e) => toast(e instanceof Error ? e.message : String(e), true))

export function ViewPicker() {
  const prefs = useViewPrefs()
  const save = (patch: Partial<typeof prefs>) => keep(saveViewPrefs({ views: prefs.views, prompts: prefs.prompts, ...patch }))
  const toggle = (v: ViewId) => save({ views: prefs.views.includes(v) ? prefs.views.filter((x) => x !== v) : [...prefs.views, v] })
  const type = (v: ViewId, text: string) => useViewPrefs.setState({ prompts: { ...prefs.prompts, [v]: text } })
  return (
    <div className="cr-subj-viewpick">
      <small>{t('subj.viewsHint')}</small>
      {VIEW_IDS.map((v) => (
        <div key={v} className={`cr-subj-viewpick-row${prefs.views.includes(v) ? ' is-on' : ''}`}>
          <label><input type="checkbox" checked={prefs.views.includes(v)} onChange={() => toggle(v)} />{t(`subj.viewName.${v}`)}</label>
          {viewPrompt(prefs, v) !== viewDefault(v) && <button onClick={() => save({ prompts: { ...prefs.prompts, [v]: viewDefault(v) } })}>{t('subj.viewReset')}</button>}
          <textarea rows={2} value={prefs.prompts[v] ?? viewDefault(v)} onChange={(e) => type(v, e.target.value)} onBlur={() => save({})} />
        </div>
      ))}
    </div>
  )
}
