import { useRef, useState } from 'react'

import { apply, useSession } from '../session'
import { CATALOG, CATEGORIES, HAIR_COLORS, itemId, LIP_COLORS, stylingSteps, type Gender, type StyleKind, type Styling } from '../styling'
import { uploadFile } from '../../platform/gateway/api'
import { t } from '../../platform/i18n'
import type { Subject } from '../../library/library'
import { IconClose, IconSpark, IconUpload } from '../../ui/icons'
import { toast } from '../../ui/Toast'
import { Tile } from './Tile'

const TABS = ['look', 'outfit', 'ai'] as const
const SKILLS = ['none', 'replicate', 'persona'] as const

const SKILL_PROMPTS: Record<typeof SKILLS[number], string> = {
  none: '',
  replicate: 'Recreate the hairstyle, makeup and styling shown in the second image on this person.',
  persona: 'Design a styling look that fits the personality and story of this character.',
}

function Chips({ options, value, onChange, label }: { options: string[]; value: string; onChange: (v: string) => void; label: (v: string) => string }) {
  return <div className="cr-cs-chips">{options.map((o) => <button key={o} className={o === value ? 'is-active' : ''} onClick={() => onChange(o)}>{label(o)}</button>)}</div>
}

function Swatches({ colors, value, custom: open, onChange, label }: { colors: [string, string][]; value?: string; custom?: boolean; onChange: (v?: string) => void; label: string }) {
  const custom = value && !colors.some(([h]) => h === value) ? value : null
  return (
    <div className="cr-cs-swatches">
      {colors.map(([hex, name]) => (
        <button
          key={hex}
          title={name}
          aria-label={label}
          aria-pressed={value === hex}
          className={value === hex ? 'is-active' : ''}
          style={{ background: hex }}
          onClick={() => onChange(value === hex ? undefined : hex)}
        />
      ))}
      {open && <label className={`cr-cs-custom${custom ? ' is-active' : ''}`} title={t('cs.customColor')} style={custom ? { background: custom } : undefined}>
        <input type="color" value={custom ?? '#000000'} onChange={(e) => onChange(e.target.value)} />
      </label>}
    </div>
  )
}

function Grid({ kind, category, gender, value, onPick }: { kind: StyleKind; category: string; gender?: Gender; value?: string; onPick: (id?: string) => void }) {
  const items = CATALOG.filter((i) => i.kind === kind && i.category === category && (!gender || i.gender === gender || i.gender === 'any'))
  if (!items.length) return <div className="cr-side-empty">{t('cs.noItems')}</div>
  return (
    <div className="cr-cs-grid">
      {items.map((i) => {
        const id = itemId(i)
        return <Tile key={id} kind={kind} id={id} label={t(`cs.item.${i.key}`)} active={value === id} onClick={() => onPick(value === id ? undefined : id)} />
      })}
    </div>
  )
}

const genderOf = (s: Subject): Gender | undefined => (s.attrs?.gender === 'male' || s.attrs?.gender === 'female' ? s.attrs.gender : undefined)

export function StylingPanel({ subject }: { subject: Subject }) {
  const busy = useSession((s) => s.busy)
  const [tab, setTab] = useState<typeof TABS[number]>('look')
  const gender = genderOf(subject)
  const [cats, setCats] = useState<Record<StyleKind, string>>({ hair: CATEGORIES.hair[0], makeup: CATEGORIES.makeup[0], outfit: CATEGORIES.outfit[0] })
  const [sel, setSel] = useState<Styling>({})
  const [text, setText] = useState('')
  const [skill, setSkill] = useState<typeof SKILLS[number]>('persona')
  const [reference, setReference] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const cat = (k: StyleKind) => ({ value: cats[k], options: CATEGORIES[k], onChange: (v: string) => setCats({ ...cats, [k]: v }), label: (v: string) => t(`cs.cat.${v}`) })
  const set = (patch: Styling) => {
    const next = { ...sel, ...patch }
    if (Object.values(next).filter(Boolean).length === 2 && Object.values(sel).filter(Boolean).length === 1) toast(t('cs.multiHint'))
    setSel(next)
  }
  const steps = tab === 'ai'
    ? [[SKILL_PROMPTS[skill], text.trim(), reference && skill !== 'replicate' ? 'Use the second image as the styling reference.' : ''].filter(Boolean).join(' ')].filter(Boolean)
    : stylingSteps(sel)
  const run = async () => {
    if (tab !== 'ai') setSel({})
    for (const step of steps) if (!(await apply(step, tab === 'ai' ? reference ?? undefined : undefined, undefined, true))) return
  }
  const upload = async (f: File | undefined) => {
    if (f) setReference(await uploadFile(f, f.name))
  }

  return (
    <div className="cr-cs-panel">
      <div className="cr-cs-tabs">
        {TABS.map((k) => <button key={k} className={k === tab ? 'is-active' : ''} onClick={() => setTab(k)}>{t(`cs.styling.${k}`)}</button>)}
      </div>
      <div className="cr-cs-scroll">
        {tab === 'look' && (
          <>
            <h4>{t('cs.hair')}</h4>
            <Chips {...cat('hair')} />
            <Grid kind="hair" category={cats.hair} gender={gender} value={sel.hair} onPick={(hair) => set({ hair })} />
            <h4>{t('cs.hairColor')}</h4>
            <Swatches colors={HAIR_COLORS} custom value={sel.hairColor} onChange={(hairColor) => set({ hairColor })} label={t('cs.pickHairColor')} />
            <h4>{t('cs.makeup')}</h4>
            <Chips {...cat('makeup')} />
            <Grid kind="makeup" category={cats.makeup} gender={gender} value={sel.makeup} onPick={(makeup) => set({ makeup })} />
            <h4>{t('cs.lipColor')}</h4>
            <Swatches colors={LIP_COLORS} value={sel.lipColor} onChange={(lipColor) => set({ lipColor })} label={t('cs.pickLipColor')} />
          </>
        )}
        {tab === 'outfit' && (
          <>
            <h4>{t('cs.outfit')}</h4>
            <Chips {...cat('outfit')} />
            <Grid kind="outfit" category={cats.outfit} gender={gender} value={sel.outfit} onPick={(outfit) => set({ outfit })} />
          </>
        )}
        {tab === 'ai' && (
          <>
            <div className="cr-cs-ai">
              <textarea placeholder={t('cs.ai.placeholder')} value={text} onChange={(e) => setText(e.target.value)} />
              <div className="cr-cs-ai-ref">
                {reference
                  ? <span className="cr-cs-ref"><img src={reference} alt="" /><button title={t('cs.remove')} onClick={() => setReference(null)}><IconClose size={10} /></button></span>
                  : <button className="cr-chars-ghost" onClick={() => file.current?.click()}><IconUpload size={14} />{t('cs.ai.upload')}</button>}
                <input ref={file} type="file" accept="image/*" hidden onChange={(e) => void upload(e.target.files?.[0])} />
              </div>
            </div>
            <h4>{t('cs.ai.skill')}</h4>
            <Chips options={[...SKILLS]} value={skill} onChange={(v) => setSkill(v as typeof SKILLS[number])} label={(v) => t(`cs.ai.skill.${v}`)} />
          </>
        )}
      </div>
      <button className="cr-cs-go" disabled={busy || !steps.length || (skill === 'replicate' && tab === 'ai' && !reference)} onClick={() => void run()}>
        <IconSpark size={14} />
        {t('cs.generate')}
      </button>
    </div>
  )
}
