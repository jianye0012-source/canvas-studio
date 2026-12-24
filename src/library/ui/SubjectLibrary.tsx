import { useEffect, useState } from 'react'

import { t } from '../../platform/i18n'
import { loadCast, useCast } from '../builtinCast'
import { loadSubjects, removeSubject, SUBJECT_KINDS, useLibrary, type Subject, type SubjectKind } from '../library'
import { ask } from '../../ui/ask'
import { IconClose, IconPlus } from '../../ui/icons'
import { SubjectDialog } from './SubjectDialog'
import '../../styles/media-assets.css'

const remove = async (s: Subject) => {
  if (await ask({ title: t('massets.deleteSubject'), message: t('massets.deleteSubjectAsk'), confirm: t('massets.delete'), danger: true })) await removeSubject(s.id)
}

export function SubjectLibrary({ builtins = false }: { builtins?: boolean }) {
  const subjects = useLibrary((s) => s.subjects)
  const cast = useCast((s) => s.cast)
  const [filter, setFilter] = useState<SubjectKind | 'all'>('all')
  const [editing, setEditing] = useState<Subject | null | undefined>(undefined)
  useEffect(() => { void loadSubjects(); if (builtins) void loadCast() }, [builtins])
  const list = subjects.filter((s) => filter === 'all' || s.kind === filter)
  const shownCast = builtins ? cast.filter((s) => filter === 'all' || s.kind === filter) : []
  return (
    <div className="cr-subjlib">
      <div className="cr-subjlib-bar">
        <div className="cr-side-tabs cr-subjlib-tabs">
          {(['all', ...SUBJECT_KINDS] as const).map((k) => <button key={k} className={k === filter ? 'is-active' : ''} onClick={() => setFilter(k)}>{t(`library.kind.${k}`)}</button>)}
        </div>
        <button className="cr-home-create" onClick={() => setEditing(null)}><IconPlus size={14} />{t('subj.createTitle')}</button>
      </div>
      {list.length + shownCast.length === 0 && <div className="cr-home-none">{t(builtins ? 'home.libraryEmpty' : 'massets.noAssetYet')}</div>}
      <div className="cr-subjlib-grid">
        {list.map((s) => (
          <div key={s.id} className="cr-lib-card" title={s.description}>
            <button tabIndex={-1} aria-disabled="true"><img src={s.image} loading="lazy" /></button>
            <span>{s.name} · {t(`library.one.${s.kind}`)}</span>
            <div className="cr-subjlib-acts"><button onClick={() => setEditing(s)}>{t('massets.edit')}</button></div>
            <button className="cr-lib-del" title={t('massets.deleteSubject')} onClick={() => void remove(s)}><IconClose size={12} /></button>
          </div>
        ))}
        {shownCast.map((s) => (
          <div key={s.id} className="cr-lib-card is-builtin" title={`${s.description}\n${t('cast.readOnly')}`}>
            <button tabIndex={-1} aria-disabled="true"><img src={s.sheets?.avatar ?? s.image} loading="lazy" /></button>
            <span>{s.name} · {t(`library.one.${s.kind}`)}</span>
            <em className="cr-lib-builtin">{t('voice.builtinTag')}</em>
          </div>
        ))}
      </div>
      {editing !== undefined && <SubjectDialog subject={editing ?? undefined} onClose={() => setEditing(undefined)} />}
    </div>
  )
}
