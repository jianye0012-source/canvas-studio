import { useReactFlow } from '@xyflow/react'
import { useEffect, useRef, useState } from 'react'

import { t } from '../../platform/i18n'
import { ATTR_KEYS, matchesAttrs, type Attrs } from '../characterAttrs'
import { running, useCreation } from '../../charstudio/create'
import { loadSubjects, removeSubject, stateImage, useLibrary, type Slot, type Subject } from '../library'
import { copyToLibrary, isBuiltin, loadCast, useCast } from '../builtinCast'
import { recentFirst } from '../recent'
import { toast } from '../../ui/Toast'
import { confirmDelete } from '../../ui/ask'
import { ErrorBoundary } from '../../ui/ErrorBoundary'
import { IconListView } from '../../ui/assetIcons'
import { AttrChips, AttrEditor } from './AttrChips'
import { useEscape } from '../../ui/escape'
import { IconGrid } from '../../generation/ui/icons'
import { IconBack, IconCheck, IconChevronRight, IconClose, IconPerson, IconPlus, IconSearch, IconTrash, stroke } from '../../ui/icons'
import { insertSubject } from './LibraryPanels'
import { ReferenceGallery } from './ReferenceGallery'
import { RoleAssets } from '../../charstudio/ui/RoleAssets'
import { CreateRole } from '../../charstudio/ui/CreateRole'
import { CharStudioEditor } from '../../charstudio/ui/CharStudioEditor'
import { VariantMenu } from '../../charstudio/ui/VariantMenu'
import { useUi } from '../../canvas/ui/uiState'
import '../../styles/library.css'

type Mode = 'list' | 'carousel' | 'grid'

const Mannequin = () => (
  <svg className="cr-chars-mannequin" viewBox="0 0 120 300" aria-hidden>
    <g fill="none" stroke="currentColor" strokeWidth="1.2">
      <ellipse cx="60" cy="28" rx="15" ry="19" />
      <path d="M53 46v10M67 46v10M30 66c8-8 52-8 60 0l6 70-8 40M30 66l-6 70 8 40M42 80v60c0 30 2 60 4 120M78 80v60c0 30-2 60-4 120M46 140h28M60 150v110M44 260h14M62 260h14" />
    </g>
  </svg>
)

const IconMulti = () => stroke(16, <><rect x="3" y="3" width="9" height="9" rx="2" /><path d="M5.5 7.5l1.5 1.5 3-3M15 7v7a2 2 0 01-2 2H7" /></>)
const IconGallery = () => stroke(16, <><rect x="3" y="4" width="14" height="11" rx="2" /><circle cx="7" cy="8.5" r="1.3" /><path d="M4 13l3.5-3 2.5 2 2-1.6L16 13" /></>)

const CreateButton = ({ primary, onCreate }: { primary: boolean; onCreate: () => void }) => (
  <button className={primary ? 'cr-chars-primary' : 'cr-chars-ghost'} onClick={onCreate}>{primary ? <IconPerson size={14} /> : <IconPlus size={14} />}{t('chars.create')}</button>
)

export function CharacterLibrary({ onPick, onClose }: { onPick?: (s: Subject) => void; onClose?: () => void }) {
  const subjects = useLibrary((s) => s.subjects)
  const cast = useCast((s) => s.cast)
  const rf = useReactFlow()
  const [mode, setMode] = useState<Mode>('carousel')
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<Subject | null>(null)
  const [state, setState] = useState<string | null>(null)
  const [multi, setMulti] = useState(false)
  const [chosen, setChosen] = useState<string[]>([])
  const [filter, setFilter] = useState<Attrs>({})
  const [viewing, setViewing] = useState(false)
  const [gallery, setGallery] = useState(false)
  const creation = useCreation()
  const track = useRef<HTMLDivElement>(null)
  const onCreate = useRef(false)
  onCreate.current = creating
  const close = onClose ?? (() => useUi.setState({ panel: null }))
  useEffect(() => { void loadSubjects(); void loadCast() }, [])
  useEscape(() => (gallery ? setGallery(false) : viewing ? setViewing(false) : editing ? setEditing(null) : creating ? setCreating(false) : close()))
  const q = query.trim().toLowerCase()
  const shown = (s: Subject) => s.kind === 'character' && matchesAttrs(s.attrs, filter) && (!q || s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q))
  const list = recentFirst(subjects.filter(shown))
  const builtins = cast.filter(shown)
  const current = [...list, ...builtins].find((s) => s.id === picked) ?? null
  const readOnly = !!current && isBuiltin(current.id)
  const slides = [null, ...list, ...builtins]
  const index = current ? slides.indexOf(current) : 0
  useEffect(() => { track.current?.children[index]?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }) }, [index, mode])
  useEffect(() => { setState(current?.defaultState ?? null); setViewing(false) }, [picked])
  const step = (d: number) => setPicked(slides[Math.max(0, Math.min(slides.length - 1, index + d))]?.id ?? null)
  const add = (s: Subject, at: string | null, pending?: Slot[]) => {
    if (onPick) onPick({ ...s, image: stateImage(s, at), defaultState: at ?? undefined })
    else insertSubject(s, rf.screenToFlowPosition({ x: innerWidth / 2, y: innerHeight / 2 }), at, pending)
    close()
  }
  const opened = (id: string) => {
    const s = useLibrary.getState().subjects.find((x) => x.id === id)
    if (!s) return
    setPicked(id)
    if (!onCreate.current) return
    setCreating(false)
    setEditing(s)
  }
  const remove = async (s: Subject) => {
    if (!(await confirmDelete(s.name))) return
    setPicked(null)
    await removeSubject(s.id)
  }
  const copy = async (s: Subject) => {
    setPicked(await copyToLibrary(s))
    toast(t('cast.copied'))
  }
  const selected = list.filter((s) => chosen.includes(s.id))
  const toggleMulti = () => {
    setMulti(!multi)
    setChosen([])
    setPicked(null)
    if (!multi && mode === 'carousel') setMode('grid')
  }
  const choose = (s: Subject) => (multi ? setChosen(chosen.includes(s.id) ? chosen.filter((x) => x !== s.id) : [...chosen, s.id]) : setPicked(s.id === picked ? null : s.id))
  const isOn = (s: Subject) => (multi ? chosen.includes(s.id) : s.id === picked)
  const check = (s: Subject) => multi && <i className={`cr-chars-check${chosen.includes(s.id) ? ' is-on' : ''}`}>{chosen.includes(s.id) && <IconCheck size={12} />}</i>
  const removeChosen = async () => {
    if (!(await confirmDelete(t('shell.pickedCount', selected.length)))) return
    for (const s of selected) await removeSubject(s.id)
    setChosen([])
  }
  const addChosen = () => {
    const center = rf.screenToFlowPosition({ x: innerWidth / 2, y: innerHeight / 2 })
    selected.forEach((s) => insertSubject(s, center))
    close()
  }
  const newSlot = running(creation.stage) ? t('p3s.generatingTitle', creation.percent) : t('chars.create')

  if (editing) return (
    <div className="cr-dialog-mask" onClick={close}>
      <div className="cr-chars" onClick={(e) => e.stopPropagation()}>
        <ErrorBoundary onClose={() => setEditing(null)}>
          <CharStudioEditor subject={editing} state={state} onBack={() => setEditing(null)} onClose={close} onInsert={add} />
        </ErrorBoundary>
      </div>
    </div>
  )

  return (
    <div className="cr-dialog-mask" onClick={close}>
      <div className="cr-chars" onClick={(e) => e.stopPropagation()}>
        <header className="cr-chars-head">
          {creating && <button className="cr-chars-icon" title={t('chars.back')} onClick={() => setCreating(false)}><IconBack /></button>}
          <b>{t(creating ? 'chars.create' : 'chars.mine')}</b>
          <span className="cr-gen-fill" />
          {!creating && <button className="cr-chars-icon" title={t('gallery.title')} onClick={() => setGallery(true)}><IconGallery /></button>}
          <button className="cr-chars-icon" title={t('chars.close')} onClick={close}><IconClose size={16} /></button>
        </header>
        {gallery && <ReferenceGallery onClose={() => setGallery(false)} />}
        {creating ? (
          <div className="cr-chars-create"><CreateRole onOpen={opened} /></div>
        ) : (
          <>
            <div className="cr-chars-bar">
              <div className="cr-chars-filters">
                <AttrChips value={filter} onChange={setFilter} />
                {ATTR_KEYS.some((k) => filter[k]) && <button className="cr-chars-reset" onClick={() => setFilter({})}>{t('attr.reset')}</button>}
              </div>
              {searching
                ? (
                  <label className="cr-drawer-search cr-chars-search">
                    <IconSearch />
                    <input autoFocus placeholder={t('chars.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
                    <button onClick={() => { setSearching(false); setQuery('') }}><IconClose size={14} /></button>
                  </label>
                )
                : <button className="cr-chars-icon" title={t('chars.search')} onClick={() => setSearching(true)}><IconSearch /></button>}
              <span className="cr-gen-fill" />
              {!onPick && <button className={`cr-chars-icon${multi ? ' is-active' : ''}`} title={t('shell.multi')} onClick={toggleMulti}><IconMulti /></button>}
              {(['list', 'carousel', 'grid'] as const).map((m) => (
                <button key={m} className={`cr-chars-icon${mode === m ? ' is-active' : ''}`} title={t(`chars.mode.${m}`)} onClick={() => { setMode(m); if (m === 'carousel') setMulti(false) }}>
                  {m === 'list' ? <IconListView /> : m === 'grid' ? <IconGrid /> : <IconPerson size={16} />}
                </button>
              ))}
            </div>
            <div className="cr-chars-body">
              {mode === 'carousel' && (
                <div className="cr-chars-stage">
                  <div ref={track} className="cr-chars-track">
                    {slides.map((s, i) => (
                      <button
                        key={s?.id ?? 'new'}
                        className={`cr-chars-slide${i === index ? ' is-active' : ''}`}
                        onClick={() => setPicked(s?.id ?? null)}
                        onDoubleClick={() => (s ? add(s, state) : setCreating(true))}
                      >
                        {s ? <img src={s === current ? stateImage(s, state) : s.image} /> : <Mannequin />}
                        <span>{s ? s.name : newSlot}</span>
                      </button>
                    ))}
                  </div>
                  {index > 0 && <button className="cr-chars-arrow is-left" onClick={() => step(-1)}><IconBack size={14} /></button>}
                  {index < slides.length - 1 && <button className="cr-chars-arrow" onClick={() => step(1)}><IconChevronRight size={14} /></button>}
                </div>
              )}
              {mode === 'grid' && (
                <>
                  <h5 className="cr-chars-section">{t('chars.mine')}</h5>
                  {list.length === 0 && <div className="cr-side-empty">{t('chars.empty')}</div>}
                  <div className="cr-chars-grid">
                    {list.map((s) => (
                      <button
                        key={s.id}
                        className={`cr-chars-card${isOn(s) ? ' is-active' : ''}`}
                        title={s.description}
                        onClick={() => choose(s)}
                        onDoubleClick={() => !multi && add(s, s.defaultState ?? null)}
                      >
                        {check(s)}
                        <img src={s.image} loading="lazy" />
                        <span>{s.name}</span>
                      </button>
                    ))}
                  </div>
                  {!multi && builtins.length > 0 && (
                    <>
                      <h5 className="cr-chars-section">{t('cast.title')}</h5>
                      <div className="cr-chars-grid">
                        {builtins.map((s) => (
                          <button key={s.id} className={`cr-chars-card${isOn(s) ? ' is-active' : ''}`} title={s.description} onClick={() => choose(s)} onDoubleClick={() => add(s, null)}>
                            <img src={s.image} loading="lazy" />
                            <span>{s.name}</span>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </>
              )}
              {mode === 'list' && (
                <div className="cr-chars-list">
                  {list.length + builtins.length === 0 && <div className="cr-side-empty">{t('chars.empty')}</div>}
                  {[...list, ...(multi ? [] : builtins)].map((s) => (
                    <button key={s.id} className={`cr-chars-row${isOn(s) ? ' is-active' : ''}`} onClick={() => choose(s)} onDoubleClick={() => !multi && add(s, s.defaultState ?? null)}>
                      {check(s)}
                      <img src={s.image} loading="lazy" />
                      <span><b>{s.name}</b><small>{s.description}</small></span>
                    </button>
                  ))}
                </div>
              )}
              {viewing && current && <RoleAssets subject={current} readOnly={readOnly} onClose={() => setViewing(false)} />}
            </div>
            {current && !readOnly && (
              <div className="cr-chars-states">
                {[null, ...(current.states ?? [])].map((x) => (
                  <button key={x?.id ?? 'default'} className={(x?.id ?? null) === state ? 'is-active' : ''} title={x?.name ?? t('cs.state.default')} onClick={() => setState(x?.id ?? null)}>
                    <img src={x?.image ?? current.image} alt="" /><span>{x?.name ?? t('cs.state.default')}</span>
                  </button>
                ))}
                <VariantMenu subject={current} />
              </div>
            )}
            <footer className="cr-chars-foot">
              {multi ? (
                <>
                  <span className="cr-chars-count">{t('home.picked', selected.length)}</span>
                  <span className="cr-gen-fill" />
                  <button className="cr-chars-ghost" disabled={!selected.length} onClick={() => void removeChosen()}><IconTrash size={14} />{t('shell.delete')}</button>
                  <button className="cr-chars-primary" disabled={!selected.length} onClick={addChosen}>{t('chars.addToCanvas')}</button>
                </>
              ) : current && readOnly ? (
                <>
                  <CreateButton primary={false} onCreate={() => setCreating(true)} />
                  <span className="cr-gen-fill" />
                  <span className="cr-chars-count" title={t('cast.readOnly')}>{t('cast.title')}</span>
                  <button className="cr-chars-ghost" onClick={() => setViewing(!viewing)}>{t('p3s.viewAssets')}</button>
                  <button className="cr-chars-ghost" onClick={() => add(current, null)}>{t(onPick ? 'chars.useAsRef' : 'chars.addToCanvas')}</button>
                  <button className="cr-chars-primary" title={t('cast.readOnly')} onClick={() => void copy(current)}>{t('cast.copy')}</button>
                  <span className="cr-gen-fill" />
                </>
              ) : current ? (
                <>
                  <CreateButton primary={false} onCreate={() => setCreating(true)} />
                  <span className="cr-gen-fill" />
                  <AttrEditor subject={current} />
                  <button className="cr-chars-ghost" onClick={() => void remove(current)}><IconTrash size={14} />{t('chars.delete')}</button>
                  <button className="cr-chars-ghost" onClick={() => setViewing(!viewing)}>{t('p3s.viewAssets')}</button>
                  <button className="cr-chars-ghost" onClick={() => add(current, state)}>{t(onPick ? 'chars.useAsRef' : 'chars.addToCanvas')}</button>
                  <button className="cr-chars-primary" onClick={() => setEditing(current)}>{t('cs.edit')}</button>
                  <span className="cr-gen-fill" />
                </>
              ) : (
                <CreateButton primary onCreate={() => setCreating(true)} />
              )}
            </footer>
          </>
        )}
      </div>
    </div>
  )
}
