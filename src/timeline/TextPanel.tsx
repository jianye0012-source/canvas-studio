import { useEffect, useRef, useState } from 'react'

import { FontPicker } from '../fonts/FontPicker'
import { loadFonts } from '../fonts/library'
import { t } from '../platform/i18n'
import { uuid } from '../platform/id'
import { IconChevron, IconClose, IconMinus, IconPlus } from '../ui/icons'
import { useEdit } from './editStore'
import { clock, compact, round, TEXT_ANIMATIONS, type TextAnimation, type TextItem, type TextStyle } from './model'
import { DURATIONS } from './motion'
import { NumberField, TimelineSlider } from './Panels'
import { DEFAULT_STYLE, fontOf, nextFree } from './text'
import { PRESET_GROUPS, presetOf, presetStyle, TEXT_PRESETS, type TextPreset } from './textPresets'
import { SUBTITLE_LENGTH } from './TrackAdd'

type Tab = 'layout' | 'text' | 'background' | 'animation' | 'highlight'
type Change = (s: Partial<TextStyle>) => void

const WEIGHTS = ['Thin', 'ExtraLight', 'Light', 'Regular', 'Medium', 'SemiBold', 'Bold', 'ExtraBold', 'Black']
const TAB_LABELS: Record<Tab, string> = { layout: 'edit.layout', text: 'edit.textStyle', background: 'edit.background', animation: 'edit.animation', highlight: 'edit.highlight' }

function Color({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <label className="cr-tl-field is-row"><span>{label}</span><input type="color" value={value} onChange={(e) => onChange(e.target.value)} /></label>
}

const swatch = (s: TextStyle) => ({
  color: s.color,
  fontFamily: fontOf(s),
  fontWeight: s.fontWeight,
  WebkitTextStroke: s.strokeWidth ? `1px ${s.strokeColor}` : undefined,
  background: s.backgroundOpacity ? s.background : undefined,
  borderRadius: s.backgroundOpacity && s.radius ? 6 : undefined,
})

function Presets({ style, onPick }: { style: TextStyle; onPick: (p: TextPreset) => void }) {
  const [open, setOpen] = useState(false)
  const current = presetOf(style.presetId)
  useEffect(() => { if (open) void loadFonts(TEXT_PRESETS.map((p) => p.style.fontFamily)) }, [open])
  return (
    <div className="cr-tl-preset">
      <button className="cr-tl-preset-row" onClick={() => setOpen(!open)}>
        <span className="cr-tl-preset-t" style={{ color: style.color, WebkitTextStroke: style.strokeWidth ? `1px ${style.strokeColor}` : undefined }}>T</span>
        {current ? t(`edit.preset.${current.id}`) : t('edit.presetCustom')}
        <IconChevron />
      </button>
      {open && PRESET_GROUPS.map((g) => (
        <section key={g} className="cr-tl-preset-group">
          <small>{t(`edit.presetGroup.${g}`)}</small>
          <div className="cr-tl-presets">
            {TEXT_PRESETS.filter((p) => p.group === g).map((p) => (
              <button key={p.id} className={style.presetId === p.id ? 'is-active' : ''} title={t(`edit.preset.${p.id}`)} onClick={() => onPick(p)}>
                <span style={swatch({ ...DEFAULT_STYLE, ...presetStyle(p) } as TextStyle)}>{t('edit.presetSample')}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

function Fields({ tab, item, onChange, onAnimation }: { tab: Tab; item: TextItem; onChange: Change; onAnimation: (a: TextItem['animation']) => void }) {
  const s = { ...DEFAULT_STYLE, ...item.style }
  const custom = (part: Partial<TextStyle>) => onChange({ ...part, presetId: undefined })
  if (tab === 'layout') {
    return (
      <>
        <TimelineSlider label="X" value={s.x} min={0} max={100} step={0.1} unit="%" onChange={(x) => onChange({ x })} />
        <TimelineSlider label="Y" value={s.y} min={0} max={100} step={0.1} unit="%" onChange={(y) => onChange({ y })} />
        <TimelineSlider label={t('edit.maxWidth')} value={s.width} min={8} max={100} step={1} unit="%" onChange={(width) => onChange({ width })} />
        <TimelineSlider label={t('edit.textScale')} value={s.scale!} min={10} max={400} step={1} unit="%" onChange={(scale) => onChange({ scale })} />
      </>
    )
  }
  if (tab === 'text') {
    return (
      <>
        <div className="cr-tl-field is-row">
          <span>{t('edit.font')}</span>
          <FontPicker className="cr-tl-select" width={160} value={s.fontFamily} onChange={(fontFamily) => onChange({ fontFamily })} />
        </div>
        <label className="cr-tl-field is-row">
          <span>{t('edit.fontWeight')}</span>
          <select className="cr-tl-select" value={s.fontWeight} onChange={(e) => onChange({ fontWeight: Number(e.target.value) })}>
            {WEIGHTS.map((w, i) => <option key={w} value={(i + 1) * 100}>{w}</option>)}
          </select>
        </label>
        <TimelineSlider label={t('edit.fontSize')} value={s.fontSize} min={8} max={400} step={1} unit="px" onChange={(fontSize) => onChange({ fontSize })} />
        <TimelineSlider label={t('edit.letterSpacing')} value={s.letterSpacing!} min={-20} max={100} step={1} unit="px" onChange={(letterSpacing) => onChange({ letterSpacing })} />
        <TimelineSlider label={t('edit.lineHeight')} value={s.lineHeight! * 100} min={50} max={500} step={5} unit="%" onChange={(v) => onChange({ lineHeight: v / 100 })} />
        <Color label={t('edit.color')} value={s.color} onChange={(color) => custom({ color })} />
        <Color label={t('edit.strokeColor')} value={s.strokeColor} onChange={(strokeColor) => custom({ strokeColor })} />
        <TimelineSlider label={t('edit.strokeWidth')} value={s.strokeWidth} min={0} max={20} step={1} unit="px" onChange={(strokeWidth) => custom({ strokeWidth })} />
      </>
    )
  }
  if (tab === 'background') {
    return (
      <>
        <Color label={t('edit.backgroundColor')} value={s.background} onChange={(background) => onChange({ background })} />
        <TimelineSlider label={t('edit.backgroundOpacity')} value={s.backgroundOpacity} min={0} max={100} step={1} unit="%" onChange={(backgroundOpacity) => onChange({ backgroundOpacity })} />
        <TimelineSlider label={t('edit.radius')} value={s.radius!} min={0} max={200} step={1} unit="px" onChange={(radius) => onChange({ radius })} />
        <TimelineSlider label={t('edit.blur')} value={s.blur!} min={0} max={100} step={1} unit="px" onChange={(blur) => onChange({ blur })} />
      </>
    )
  }
  if (tab === 'highlight') {
    return (
      <>
        <div className="cr-tl-field">
          <span>{t('edit.wordHighlight')}</span>
          <div className="cr-opt-row">
            {[true, false].map((on) => (
              <button key={String(on)} className={!!s.highlight === on ? 'is-active' : ''} onClick={() => onChange({ highlight: on })}>{t(on ? 'edit.on' : 'edit.off')}</button>
            ))}
          </div>
        </div>
        <Color label={t('edit.highlightColor')} value={s.highlightColor!} onChange={(highlightColor) => onChange({ highlightColor })} />
        <Color label={t('edit.highlightBackground')} value={s.highlightBackground!} onChange={(highlightBackground) => onChange({ highlightBackground })} />
      </>
    )
  }
  const anim = item.animation
  const pick = (type: TextAnimation) => onAnimation(type === 'none' ? undefined : { type, duration: DURATIONS[type] })
  return (
    <>
      <label className="cr-tl-field is-row">
        <span>{t('edit.animationType')}</span>
        <select className="cr-tl-select" value={anim?.type ?? 'none'} onChange={(e) => pick(e.target.value as TextAnimation)}>
          {TEXT_ANIMATIONS.map((a) => <option key={a} value={a}>{t(`edit.anim.${a}`)}</option>)}
        </select>
      </label>
      {anim && <NumberField label={t('edit.animationDuration')} value={anim.duration} step={0.1} min={0.1} max={10} suffix="s" onChange={(duration) => onAnimation({ ...anim, duration })} />}
    </>
  )
}

function StyleEditor({ kind, item, update, applyAll }: { kind: 'text' | 'subtitle'; item: TextItem; update: (data: Partial<TextItem>, merge?: string) => void; applyAll: () => void }) {
  const [tab, setTab] = useState<Tab>('layout')
  const [closed, setClosed] = useState<Tab[]>([])
  const sections = useRef<Partial<Record<Tab, HTMLElement | null>>>({})
  const tabs: Tab[] = ['layout', 'text', 'background', kind === 'text' ? 'animation' : 'highlight']
  const pickPreset = (p: TextPreset) => {
    const animation = p.animation && { type: p.animation, duration: DURATIONS[p.animation] }
    update({ style: { ...item.style, ...presetStyle(p) }, ...(kind === 'text' ? { animation } : {}) }, 'preset')
  }
  const jump = (x: Tab) => {
    setTab(x)
    setClosed(closed.filter((c) => c !== x))
    sections.current[x]?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }
  return (
    <>
      <textarea className="cr-tl-textedit" value={item.text} placeholder={t('edit.typeText')} onChange={(e) => update({ text: e.target.value }, 'text')} />
      <Presets style={item.style} onPick={pickPreset} />
      <div className="cr-tl-tabs is-sticky">{tabs.map((x) => <button key={x} className={x === tab ? 'is-active' : ''} onClick={() => jump(x)}>{t(TAB_LABELS[x])}</button>)}</div>
      {tabs.map((x) => (
        <section key={x} className="cr-tl-section" ref={(el) => { sections.current[x] = el }}>
          <button className="cr-tl-section-head" aria-expanded={!closed.includes(x)} onClick={() => setClosed(closed.includes(x) ? closed.filter((c) => c !== x) : [...closed, x])}>
            {t(TAB_LABELS[x])}{closed.includes(x) ? <IconPlus size={12} /> : <IconMinus size={12} />}
          </button>
          {!closed.includes(x) && <Fields tab={x} item={item} onChange={(s) => update({ style: { ...item.style, ...s } }, Object.keys(s).join())} onAnimation={(animation) => update({ animation })} />}
        </section>
      ))}
      <div className="cr-tl-footer"><button onClick={applyAll}>{t(kind === 'subtitle' ? 'edit.applyAllSubtitles' : 'edit.applyAllTexts')}</button></div>
    </>
  )
}

export function TextPanel({ kind }: { kind: 'text' | 'subtitle' }) {
  const { tl, selectedText, commit, selectText, seek, time, setPanel } = useEdit()
  const key = kind === 'text' ? 'texts' : 'subtitles'
  const items = tl[key]
  const item = items.find((x) => x.id === selectedText)
  const [view, setView] = useState<'list' | 'style'>(item ? 'style' : 'list')
  const [query, setQuery] = useState('')
  const multi = items.some((x) => x.track > 0)
  const update = (id: string, data: Partial<TextItem>, merge?: string) => commit(compact({ ...tl, [key]: items.map((x) => (x.id === id ? { ...x, ...data } : x)) }), merge && `${id}:${merge}`)
  const applyAll = (style: TextStyle) => commit({ ...tl, [key]: items.map((x) => ({ ...x, style: { ...x.style, ...style } })) })
  const addAfter = (after?: TextItem) => {
    const track = after?.track ?? 0
    const start = nextFree(items.filter((x) => x.track === track), after ? after.endTime : time, SUBTITLE_LENGTH)
    const cue: TextItem = { id: uuid(), startTime: start, endTime: round(start + SUBTITLE_LENGTH), text: t('edit.defaultSubtitle'), track, style: after?.style ?? items[0]?.style ?? DEFAULT_STYLE }
    commit(compact({ ...tl, subtitles: [...tl.subtitles, cue].sort((a, b) => a.startTime - b.startTime) }))
    selectText(cue.id)
  }
  const editor = item
    ? <StyleEditor kind={kind} item={item} update={(data, merge) => update(item.id, data, merge)} applyAll={() => applyAll(item.style)} />
    : <div className="cr-side-empty">{t(kind === 'text' ? 'edit.pickText' : 'edit.pickSubtitle')}</div>
  if (kind === 'text') return <div className="cr-tl-panel-body">{editor}</div>
  return (
    <>
      <header>
        <div className="cr-tl-head-tabs">
          {(['list', 'style'] as const).map((v) => <button key={v} className={v === view ? 'is-active' : ''} onClick={() => setView(v)}>{t(`edit.subtitleView.${v}`)}</button>)}
        </div>
        <button title={t('edit.closePanel')} onClick={() => setPanel(null)}><IconClose size={14} /></button>
      </header>
      <div className="cr-tl-panel-body">
        {view === 'style' ? editor : (
          <>
            <input className="cr-tl-search" value={query} placeholder={t('edit.searchSubtitles')} onChange={(e) => setQuery(e.target.value)} />
            <div className="cr-tl-actions"><button onClick={() => addAfter()}>{t('edit.newSubtitle')}</button></div>
            <div className="cr-tl-cues">
              {items.filter((x) => x.text.toLowerCase().includes(query.trim().toLowerCase())).map((x) => (
                <div key={x.id} className={`cr-tl-cue${x.id === selectedText ? ' is-active' : ''}`} onClick={() => { selectText(x.id); seek(x.startTime) }}>
                  <small>{clock(x.startTime)} - {clock(x.endTime)}{multi ? ` · ${t('edit.subtitleTrack', x.track + 1)}` : ''}</small>
                  <textarea value={x.text} placeholder={t('edit.typeText')} onChange={(e) => update(x.id, { text: e.target.value }, 'text')} />
                  <div className="cr-tl-cue-acts">
                    <button title={t('edit.addAfter')} onClick={(e) => { e.stopPropagation(); addAfter(x) }}><IconPlus size={12} /></button>
                    <button
                      title={t('home.delete')}
                      onClick={(e) => { e.stopPropagation(); commit(compact({ ...tl, subtitles: items.filter((y) => y.id !== x.id) })) }}
                    >
                      <IconClose size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  )
}
