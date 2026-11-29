import { useRef, useState } from 'react'

import { ATTR_KEYS, ATTRS, type Attr, type Attrs } from '../characterAttrs'
import { t } from '../../platform/i18n'
import { updateSubject, type Subject } from '../library'
import { IconCheck, IconChevron } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import '../../styles/library.css'

function Chip({ attr, value, onPick }: { attr: Attr; value?: string; onPick: (v: string | undefined) => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <button ref={ref} className={`cr-attr-chip${value ? ' is-set' : ''}${open ? ' is-open' : ''}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        {value ? t(`attr.${attr}.${value}`) : t(`attr.${attr}`)}<IconChevron size={10} />
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} placement="bottom" className="cr-zoom-menu cr-attr-menu">
        {Object.keys(ATTRS[attr]).map((v) => (
          <button key={v} onClick={() => { onPick(v === value ? undefined : v); setOpen(false) }}>{t(`attr.${attr}.${v}`)}{v === value && <IconCheck />}</button>
        ))}
      </Popover>
    </>
  )
}

export function AttrEditor({ subject }: { subject: Subject }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <button ref={ref} className="cr-chars-ghost" onClick={() => setOpen(!open)}>{t('attr.edit')}</button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-chars-attrs">
        <AttrPills value={subject.attrs ?? {}} onChange={(attrs) => void updateSubject(subject.id, (s) => ({ ...s, attrs }))} />
      </Popover>
    </>
  )
}

function AttrPills({ value, onChange }: { value: Attrs; onChange: (v: Attrs) => void }) {
  return (
    <>
      {ATTR_KEYS.map((k) => (
        <section key={k} className="cr-attr-pills">
          <h4>{t(`attr.${k}`)}</h4>
          <div className="cr-attr-row">
            {Object.keys(ATTRS[k]).map((v) => (
              <button key={v} className={value[k] === v ? 'is-active' : ''} onClick={() => onChange({ ...value, [k]: value[k] === v ? undefined : v })}>
                {t(`attr.${k}.${v}`)}
              </button>
            ))}
          </div>
        </section>
      ))}
    </>
  )
}

export function AttrChips({ value, onChange, keys = ATTR_KEYS }: { value: Attrs; onChange: (v: Attrs) => void; keys?: Attr[] }) {
  return <>{keys.map((k) => <Chip key={k} attr={k} value={value[k]} onPick={(v) => onChange({ ...value, [k]: v })} />)}</>
}
