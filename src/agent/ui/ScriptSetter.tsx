import { useRef, useState, type ReactNode } from 'react'

import { FIELD_MAX, fieldValue, genreLabels, options, OTHER_GENRE, PRESETS, SETTER_FIELDS, useAgentMode, type ScriptSetting, type SetterField } from '../modes'
import { setPrefs, usePrefs } from '../prefs'
import { t } from '../../platform/i18n'
import { IconClose, IconFilm, IconPlus } from '../../ui/icons'
import { IconAudience, IconGlobe, IconHook, IconPalette, IconSmile } from './directorIcons'
import { Popover } from '../../ui/Popover'

const FIELD_ICONS: Record<SetterField, (p: { size?: number }) => ReactNode> = { tone: IconSmile, cast: IconAudience, setting: IconGlobe, engine: IconHook, look: IconPalette, structure: IconFilm }

function toggle(list: number[], i: number, max: number) {
  if (list.includes(i)) return list.filter((x) => x !== i)
  return max === 1 ? [i] : list.length < max ? [...list, i] : list
}

function FieldCard({ field, value, onChange }: { field: SetterField; value: ScriptSetting; onChange: (v: ScriptSetting) => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const Icon = FIELD_ICONS[field]
  const shown = field === 'structure' ? [t('director.episodes', value.episodes), fieldValue(value, field)].filter(Boolean).join(' · ') : fieldValue(value, field) || t('director.auto')
  const chips = (
    <div className="cr-opt-row">
      {options(field).map((o, i) => (
        <button
          key={o}
          className={value[field].includes(i) ? 'is-active' : ''}
          onClick={() => onChange({ ...value, [field]: toggle(value[field], i, FIELD_MAX[field]), ...(field === 'look' ? { customLook: '' } : {}) })}
        >
          {o}
        </button>
      ))}
    </div>
  )
  return (
    <>
      <button ref={ref} className={`cr-setter-card${open ? ' is-open' : ''}`} onClick={() => setOpen(!open)}>
        <span className="cr-setter-card-icon"><Icon size={18} /></span>
        <span><small>{t(`director.field.${field}`)}</small><b>{shown}</b></span>
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-settings cr-setter-pop">
        {field === 'structure' && (
          <section>
            <h4>{t('director.episodeCount')}</h4>
            <div className="cr-episodes">
              <input type="range" min={1} max={100} value={value.episodes} onChange={(e) => onChange({ ...value, episodes: Number(e.target.value) })} />
              <span>{t('director.episodes', value.episodes)}</span>
            </div>
          </section>
        )}
        <section>
          <h4>{t(`director.field.${field}`)}<small>{FIELD_MAX[field] === 1 ? t('director.single') : t('director.maxPick', FIELD_MAX[field])}</small></h4>
          {chips}
          {field === 'look' && (
            <input
              className="cr-side-search"
              value={value.customLook}
              placeholder={t('director.customLook')}
              onChange={(e) => onChange({ ...value, customLook: e.target.value, look: [] })}
            />
          )}
        </section>
      </Popover>
    </>
  )
}

export function ScriptSetter() {
  const draft = useAgentMode((s) => s.setterOpen)
  const showHot = usePrefs((s) => s.showHot)
  const [fusing, setFusing] = useState(false)
  const [preset, setPreset] = useState(-1)
  if (!draft) return null
  const set = (v: ScriptSetting) => useAgentMode.setState({ setterOpen: v })
  const close = () => { setFusing(false); setPreset(-1); useAgentMode.setState({ setterOpen: null }) }
  const confirm = () => { useAgentMode.setState({ setter: draft }); close() }
  const pickGenre = (i: number) => {
    const [first, ...rest] = draft.genres
    set({ ...draft, genres: fusing ? (i === first ? [first] : [first, i]) : [i, ...rest.filter((g) => g !== i)] })
    setFusing(false)
  }
  const labels = genreLabels(draft)
  return (
    <div className="cr-dialog-mask" onClick={close}>
      <div className="cr-setter" onClick={(e) => e.stopPropagation()}>
        {showHot && (
          <aside className="cr-setter-hot">
            <h3>{t('director.hotTitle', PRESETS.length)}</h3>
            {options('presets').map((name, i) => (
              <button key={name} className={preset === i ? 'is-active' : ''} title={options('loglines')[i]} onClick={() => { setPreset(i); set({ ...PRESETS[i] }) }}><i>{i + 1}</i>{name}</button>
            ))}
          </aside>
        )}
        <section className="cr-setter-main">
          <header><b>{t('director.setter')}</b><button onClick={close}><IconClose size={18} /></button></header>
          <div className="cr-setter-genre">
            <div className="cr-setter-genres">
              {options('genres').map((g, i) => (
                <button key={g} className={draft.genres.includes(i) ? 'is-active' : ''} aria-pressed={draft.genres.includes(i)} onClick={() => pickGenre(i)}>{g}</button>
              ))}
            </div>
            <div className="cr-setter-orbs">
              <div className="cr-setter-orb">{labels[0]}</div>
              {labels[1]
                ? (
                  <button className="cr-setter-orb is-second" title={t('director.removeFusion')} onClick={() => set({ ...draft, genres: [draft.genres[0]] })}>
                    {labels[1]}<IconClose size={12} />
                  </button>
                )
                : <button className={`cr-setter-orb is-add${fusing ? ' is-active' : ''}`} onClick={() => setFusing(!fusing)}><IconPlus size={22} />{t('director.fusion')}</button>}
            </div>
          </div>
          {draft.genres.includes(OTHER_GENRE) && (
            <input
              className="cr-side-search cr-setter-other"
              value={draft.other}
              placeholder={t('director.otherGenre')}
              onChange={(e) => set({ ...draft, other: e.target.value })}
            />
          )}
          <div className="cr-setter-cards">
            {SETTER_FIELDS.map((f) => <FieldCard key={f} field={f} value={draft} onChange={set} />)}
          </div>
          <footer>
            <label className="cr-switch"><input type="checkbox" checked={showHot} onChange={(e) => setPrefs({ showHot: e.target.checked })} /><span />{t('director.showHot')}</label>
            <span className="cr-gen-fill" />
            <button className="cr-btn" onClick={close}>{t('director.cancel')}</button>
            <button className="cr-btn is-primary" onClick={confirm}>{t('director.confirm')}</button>
          </footer>
        </section>
      </div>
    </div>
  )
}
