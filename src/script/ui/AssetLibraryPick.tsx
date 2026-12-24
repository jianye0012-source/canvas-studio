import { useEffect, useState } from 'react'

import { t } from '../../platform/i18n'
import { folderPath, loadAssetLibrary, useAssetLibrary } from '../../library/assetLibrary'
import { assetMedia, loadAssets, matchesAsset, useAssets, type AssetType, type MediaAsset } from '../../library/assets'
import { entriesIn } from '../../library/assetTree'
import { FolderGlyph } from '../../library/ui/folderIcons'

const TYPES: (AssetType | null)[] = [null, 'other', 'character', 'scene', 'prop', 'style']

const imageOf = (a: MediaAsset) => assetMedia(a).find((m) => m.kind === 'image')?.src

export function AssetLibraryPick({ onPick }: { onPick: (a: MediaAsset, image: string) => void }) {
  const assets = useAssets((s) => s.assets)
  const folders = useAssetLibrary((s) => s.folders)
  const [path, setPath] = useState<string | undefined>()
  const [query, setQuery] = useState('')
  const [type, setType] = useState<AssetType | null>(null)
  useEffect(() => { void loadAssets(); void loadAssetLibrary() }, [])
  const flat = !!query.trim() || type !== null
  const entries = flat
    ? assets.filter((a) => matchesAsset(a, query, []) && (type === null || a.type === type)).map((asset) => ({ asset, folder: undefined }))
    : entriesIn(path, assets, folders)
  const shown = entries.filter((e) => e.folder || imageOf(e.asset))
  return (
    <>
      <div className="cr-sc-libbar">
        <input className="cr-side-search" value={query} placeholder={t('massets.searchPlaceholder')} onChange={(e) => setQuery(e.target.value)} />
        <span className="cr-sc-crumbs">
          {[undefined, ...(flat ? [] : folderPath(path).map((f) => f.id))].map((id, i, all) => (
            <button key={id ?? 'root'} disabled={i === all.length - 1} onClick={() => setPath(id)}>{id ? folders.find((f) => f.id === id)?.name : t('massets.library')}</button>
          ))}
        </span>
      </div>
      <nav className="cr-side-tabs">
        {TYPES.map((x) => <button key={x ?? 'all'} className={x === type ? 'is-active' : ''} onClick={() => setType(x)}>{x ? t(`massets.type.${x}`) : t('massets.all')}</button>)}
      </nav>
      {shown.length ? (
        <div className="cr-sc-grid">
          {shown.map(({ asset, folder }) => (folder
            ? <button key={folder.id} onClick={() => setPath(folder.id)}><FolderGlyph icon={folder.cover} size={150} /><span>{folder.name}</span></button>
            : <button key={asset.id} onClick={() => onPick(asset, imageOf(asset)!)}><img src={imageOf(asset)} loading="lazy" /><span>{asset.name}</span></button>))}
        </div>
      ) : <p className="cr-sc-none">{t('shots.noLibrary')}</p>}
    </>
  )
}
