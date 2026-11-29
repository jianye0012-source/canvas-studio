import { useRef, useState } from 'react'

import { t } from '../../platform/i18n'
import { presetDesc, presetName, presetOf, presetSpan, SCRIPT_PRESETS } from '../scriptPresets'
import { IconClose, IconFilm } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import '../../styles/skills.css'

export function ScriptPresetChip({ value, onChange }: { value?: string | null; onChange: (id: string | undefined) => void }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [open, setOpen] = useState(false)
  const current = presetOf(value)
  const pick = (id: string | undefined) => { onChange(id); setOpen(false) }
  return (
    <>
      <span ref={ref} className={`cr-chip cr-spreset-chip${current ? ' cr-chip-op' : ''}`} onClick={() => setOpen(!open)}>
        <IconFilm size={14} />{current ? t('spreset.with', presetName(current)) : t('spreset.title')}
        {current && <span className="cr-chip-x" onClick={(e) => { e.stopPropagation(); pick(undefined) }}><IconClose size={10} /></span>}
      </span>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-spreset-pop">
        <h4>{t('spreset.title')}<small>{t('spreset.hint')}</small></h4>
        <div className="cr-spreset-grid">
          {SCRIPT_PRESETS.map((p) => (
            <button key={p.id} className={p.id === value ? 'is-active' : ''} onClick={() => pick(p.id === value ? undefined : p.id)}>
              <b>{presetName(p)}</b>
              <small>{presetDesc(p)}</small>
              <i>{presetSpan(p)}</i>
            </button>
          ))}
        </div>
      </Popover>
    </>
  )
}
