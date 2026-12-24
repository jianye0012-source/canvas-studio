import { useState } from 'react'

import { useBot } from '../../agent/bot'
import { t } from '../../platform/i18n'
import { canMoveFolder, canNest, moveAssetFolder, setFolderIcon, useAssetLibrary, type AssetFolder } from '../assetLibrary'
import { moveAssets, useAssets, type MediaAsset } from '../assets'
import { assetsUnder, placeOf } from '../assetTree'
import { IconBack, IconChevronRight, IconClose } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { toast } from '../../ui/Toast'
import { deleteAsset, deleteFolder, downloadAssets, toAgent, useToCanvas } from './assetActions'
import { FolderTargets, TagList } from './AssetTargets'
import { FolderIconPicker } from './folderIcons'

export type MenuTarget = { asset: MediaAsset; folder?: undefined } | { folder: AssetFolder; asset?: undefined }

interface Props { target: MenuTarget; anchor: HTMLElement; onClose: () => void; onRename: () => void; onSubfolder: (parent: string) => void; onApplied?: () => void }

export function AssetMenu({ target, anchor, onClose, onRename, onSubfolder, onApplied }: Props) {
  const [page, setPage] = useState<'main' | 'move' | 'tags' | 'icon'>('main')
  const agent = useBot((s) => s.enabled !== false)
  const assets = useAssets((s) => s.assets)
  const folders = useAssetLibrary((s) => s.folders)
  const toCanvas = useToCanvas()
  const { asset, folder } = target
  const held = folder ? assetsUnder(folder.id, assets, folders) : [asset]
  const done = (fn: () => unknown) => () => { onClose(); void fn() }
  const sub = (label: string, next: typeof page) => <button onClick={() => setPage(next)}>{label}<IconChevronRight size={12} /></button>
  const back = <button className="cr-lib-menu-back" onClick={() => setPage('main')}><IconBack size={14} />{t('lib.back')}</button>
  const move = async (to: string | undefined) => {
    onClose()
    if (asset) await moveAssets([asset.id], to)
    else await moveAssetFolder(folder.id, to)
    toast(t('massets.moved'))
  }
  const blocked = (to: string | undefined) => (asset ? placeOf(asset, folders) === to : to === folder.parent || !canMoveFolder(folder.id, to))

  if (page === 'tags' && asset) {
    return (
      <Popover anchor={anchor} open onClose={onClose} placement="bottom" className="cr-zoom-menu cr-lib-menu cr-tag-panel">
        <div className="cr-tag-panel-head"><b>{t('massets.setTags')}</b><button title={t('massets.close')} onClick={onClose}><IconClose size={12} /></button></div>
        <TagList ids={[asset.id]} />
      </Popover>
    )
  }
  return (
    <Popover anchor={anchor} open onClose={onClose} placement="bottom" className={`cr-zoom-menu cr-lib-menu${page === 'icon' ? ' is-wide' : ''}`}>
      {page === 'move' && <>{back}<FolderTargets disabled={blocked} onPick={(to) => void move(to)} /></>}
      {page === 'icon' && folder && <>{back}<FolderIconPicker value={folder.cover ?? null} onApply={(key) => { onClose(); void setFolderIcon(folder.id, key) }} /></>}
      {page === 'main' && (
        <>
          {agent && !onApplied && <button onClick={done(() => toAgent(held))}>{t('massets.toAgent')}</button>}
          <button onClick={done(() => { toCanvas(held, { group: folder?.name }); onApplied?.() })}>{t(onApplied ? 'massets.add' : 'massets.toCanvas')}</button>
          {folder && sub(t('massets.changeIcon'), 'icon')}
          {folder && canNest(folder.id) && <button onClick={done(() => onSubfolder(folder.id))}>{t('massets.newSubfolder')}</button>}
          {sub(t('massets.moveTo'), 'move')}
          {asset && <button onClick={() => setPage('tags')}>{t('massets.setTags')}</button>}
          <div className="cr-menu-sep" />
          <button onClick={done(() => downloadAssets(held))}>{t('massets.download')}</button>
          <button onClick={done(onRename)}>{t('massets.rename')}</button>
          <button className="is-danger" onClick={done(() => (asset ? deleteAsset(asset, t(onApplied ? 'massets.deleteMaterial' : 'massets.deleteTitle')) : deleteFolder(folder)))}>
            {t('massets.delete')}
          </button>
        </>
      )}
    </Popover>
  )
}
