import { useState, type ReactNode } from 'react'

import { t } from '../../platform/i18n'
import { tagLabel, tagList, useAssetLibrary } from '../assetLibrary'
import { tagAssets, useAssets } from '../assets'
import { IconFolder } from '../../ui/assetIcons'
import { IconCheck, IconPlus } from '../../ui/icons'
import { NewTag } from './AssetPickers'

export function FolderTargets({ disabled, onPick }: { disabled: (id: string | undefined) => boolean; onPick: (id: string | undefined) => void }) {
  const folders = useAssetLibrary((s) => s.folders)
  const row = (id: string | undefined, name: string, depth: number) => (
    <button key={id ?? 'root'} disabled={disabled(id)} style={{ paddingLeft: 10 + depth * 16 }} onClick={() => onPick(id)}>
      <span><IconFolder size={16} />{name || t('massets.unnamed')}</span>
    </button>
  )
  const branch = (parent: string | undefined, depth: number): ReactNode[] =>
    folders.filter((f) => f.parent === parent).flatMap((f) => [row(f.id, f.name, depth), ...branch(f.id, depth + 1)])
  return (
    <>
      <div className="cr-lib-menu-head">{t('massets.library')}</div>
      {row(undefined, t('massets.rootFolder'), 0)}
      {branch(undefined, 1)}
    </>
  )
}

export function TagList({ ids }: { ids: string[] }) {
  useAssetLibrary((s) => s.tags)
  const assets = useAssets((s) => s.assets).filter((a) => ids.includes(a.id))
  const [adding, setAdding] = useState(false)
  const has = (tag: string) => assets.length > 0 && assets.every((a) => a.tags?.includes(tag))
  return (
    <>
      <div className="cr-lib-menu-head">{t('massets.tags')}<button title={t('massets.newTag')} onClick={() => setAdding(true)}><IconPlus size={14} /></button></div>
      {adding && <NewTag onCreate={(tag) => void tagAssets(ids, tag, true)} onDone={() => setAdding(false)} />}
      {tagList().map((tag) => <button key={tag} onClick={() => void tagAssets(ids, tag, !has(tag))}>{tagLabel(tag)}{has(tag) && <IconCheck />}</button>)}
      {!tagList().length && <div className="cr-lib-menu-empty">{t('massets.noTags')}</div>}
    </>
  )
}
