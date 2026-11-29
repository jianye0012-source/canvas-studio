import { useState } from 'react'

import { dirty, removeState, renameState, saveAsState, switchState, useSession } from '../session'
import { t } from '../../platform/i18n'
import { newState, updateSubject, type Subject } from '../../library/library'
import { IconCopy, IconPlus, IconTrash } from '../../ui/icons'

export function StatesList({ subject }: { subject: Subject }) {
  const { state, busy } = useSession()
  const [renaming, setRenaming] = useState<string | null>(null)
  const states = subject.states ?? []
  const go = (id: string | null) => {
    if (id === state || (dirty() && !confirm(t('cs.state.discard')))) return
    switchState(id)
  }
  const next = () => t('cs.state.number', states.length + 1)
  return (
    <section className="cr-cs-states">
      <header>
        <b>{t('cs.state.title')}</b>
        <button title={t('cs.state.new')} disabled={busy} onClick={() => void saveAsState(next())}><IconPlus size={14} /></button>
      </header>
      <button className={`cr-cs-state${state === null ? ' is-active' : ''}`} onClick={() => go(null)}>
        <img src={subject.image} alt="" /><span>{t('cs.state.default')}</span>
      </button>
      {states.map((s) => (
        <div key={s.id} className={`cr-cs-state${state === s.id ? ' is-active' : ''}`} onClick={() => go(s.id)}>
          <img src={s.image} alt="" />
          {renaming === s.id
            ? <input
                autoFocus
                defaultValue={s.name}
                aria-label={t('cs.state.name')}
                onClick={(e) => e.stopPropagation()}
                onBlur={(e) => { setRenaming(null); if (e.target.value.trim()) void renameState(s.id, e.target.value.trim()) }}
                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
              />
            : <span onDoubleClick={() => setRenaming(s.id)}>{s.name}</span>}
          <button
            title={t('cs.state.copy')}
            onClick={(e) => {
              e.stopPropagation()
              void updateSubject(subject.id, (x) => ({ ...x, states: [...(x.states ?? []), newState(t('cs.state.copyName', s.name), s)] }))
            }}
          >
            <IconCopy size={13} />
          </button>
          <button title={t('cs.state.delete')} onClick={(e) => { e.stopPropagation(); void removeState(s.id) }}><IconTrash size={13} /></button>
        </div>
      ))}
    </section>
  )
}
