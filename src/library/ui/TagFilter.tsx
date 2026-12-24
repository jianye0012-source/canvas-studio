import { useState } from 'react'

import { tagLabel, tagList, useAssetLibrary } from '../assetLibrary'
import { t } from '../../platform/i18n'
import { IconPlus } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { NewTag } from './AssetPickers'

export function TagFilter({ anchor, value, onApply, onClose }: { anchor: HTMLElement | null; value: string[]; onApply: (tags: string[]) => void; onClose: () => void }) {
  useAssetLibrary((s) => s.tags)
  const [draft, setDraft] = useState(value)
  const [adding, setAdding] = useState(false)
  return (
    <Popover anchor={anchor} open onClose={onClose} placement="bottom" className="cr-lib-filter">
      <header><b>{t('massets.filter')}</b><button onClick={() => setDraft([])}>{t('massets.reset')}</button></header>
      <div className="cr-lib-menu-head">{t('massets.tags')}<button title={t('massets.newTag')} onClick={() => setAdding(true)}><IconPlus size={14} /></button></div>
      {adding && <NewTag onCreate={() => {}} onDone={() => setAdding(false)} />}
      <div className="cr-lib-chips">
        {tagList().map((tag) => (
          <button key={tag} className={draft.includes(tag) ? 'is-active' : ''} onClick={() => setDraft(draft.includes(tag) ? draft.filter((x) => x !== tag) : [...draft, tag])}>
            {tagLabel(tag)}
          </button>
        ))}
      </div>
      <footer>
        <button onClick={onClose}>{t('ask.cancel')}</button>
        <button className="is-primary" onClick={() => { onApply(draft); onClose() }}>{t('massets.apply')}</button>
      </footer>
    </Popover>
  )
}
