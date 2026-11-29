import { useState } from 'react'

import { addTag, useFolders } from '../assetFolders'
import { t } from '../../platform/i18n'
import { IconPlus } from '../../ui/icons'
import { Popover } from '../../ui/Popover'

export function TagFilter({ anchor, value, onApply, onClose }: { anchor: HTMLElement | null; value: string[]; onApply: (tags: string[]) => void; onClose: () => void }) {
  const tags = useFolders((s) => s.tags)
  const [draft, setDraft] = useState(value)
  const [adding, setAdding] = useState(false)
  const create = async (name: string) => {
    setAdding(false)
    if (name.trim()) await addTag(name.trim())
  }
  return (
    <Popover anchor={anchor} open onClose={onClose} placement="bottom" className="cr-lib-filter">
      <header><b>{t('lib.filter')}</b><button onClick={() => setDraft([])}>{t('lib.reset')}</button></header>
      <div className="cr-lib-menu-head">{t('lib.tags')}<button title={t('lib.newTag')} onClick={() => setAdding(true)}><IconPlus size={14} /></button></div>
      {adding && (
        <input
          className="cr-lib-menu-input"
          autoFocus
          placeholder={t('lib.tagName')}
          onBlur={(e) => void create(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.stopPropagation(); setAdding(false) } }}
        />
      )}
      <div className="cr-lib-chips">
        {!tags.length && !adding && <span className="cr-lib-menu-empty">{t('lib.noTags')}</span>}
        {tags.map((tag) => (
          <button key={tag} className={draft.includes(tag) ? 'is-active' : ''} onClick={() => setDraft(draft.includes(tag) ? draft.filter((x) => x !== tag) : [...draft, tag])}>
            {tag}
          </button>
        ))}
      </div>
      <footer>
        <button onClick={onClose}>{t('ask.cancel')}</button>
        <button className="is-primary" onClick={() => { onApply(draft); onClose() }}>{t('lib.apply')}</button>
      </footer>
    </Popover>
  )
}
