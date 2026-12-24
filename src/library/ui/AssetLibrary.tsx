import { useEffect, useRef, useState, type DragEvent, type MouseEvent, type ReactNode } from 'react'

import { ASSET_FOLDER_MIME, ASSET_MIME, dragAsset } from '../../canvas/refDrag'
import { useUi } from '../../canvas/ui/uiState'
import { IconFilter } from '../../generation/ui/icons'
import { t } from '../../platform/i18n'
import { addAssetFolder, addDefaultFolders, canMoveFolder, folderPath, loadAssetLibrary, moveAssetFolder, renameAssetFolder, useAssetLibrary } from '../assetLibrary'
import { loadAssets, matchesAsset, moveAssets, renameAsset, useAssets, type MediaAsset } from '../assets'
import { assetsUnder, checkOf, entriesIn, pickMore, placeOf, type Entry } from '../assetTree'
import { useNodeDrop } from '../nodeDrop'
import { IconClose, IconPlus, IconSearch } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { toast } from '../../ui/Toast'
import { openSaveAsset } from './AssetDialogs'
import { AssetMenu, type MenuTarget } from './AssetMenu'
import { AssetPreview } from './AssetPreview'
import { AssetRow, INDENT, NameInput } from './AssetRow'
import { BatchBar } from './BatchBar'
import { TagFilter } from './TagFilter'
import { IconBatch, IconManage } from './libraryIcons'
import '../../styles/library.css'
import '../../styles/media-assets.css'

const CLICK_MS = 180
const POP_HEIGHT = 520

export function AssetLibrary() {
  const assets = useAssets((s) => s.assets)
  const folders = useAssetLibrary((s) => s.folders)
  const dropHover = useNodeDrop((s) => s.hover)
  const [open, setOpen] = useState<string[]>([])
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const [tags, setTags] = useState<string[]>([])
  const [pop, setPop] = useState<'create' | 'filter' | null>(null)
  const [menu, setMenu] = useState<{ target: MenuTarget; anchor: HTMLElement } | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [making, setMaking] = useState<string | null>(null)
  const [batch, setBatch] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [ticked, setTicked] = useState<string[]>([])
  const [preview, setPreview] = useState<{ asset: MediaAsset; left: number; top: number } | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const dragging = useRef<string | null>(null)
  const clicking = useRef<ReturnType<typeof setTimeout>>(undefined)
  const createRef = useRef<HTMLButtonElement>(null)
  const filterRef = useRef<HTMLButtonElement>(null)
  useEffect(() => { void loadAssets(); void loadAssetLibrary() }, [])

  const filtering = !!query.trim() || tags.length > 0
  const found = filtering ? assets.filter((a) => matchesAsset(a, query, tags)).sort((x, y) => y.created - x.created) : []
  const expand = (id: string) => setOpen((o) => (o.includes(id) ? o : [...o, id]))
  const toggle = (id: string) => setOpen((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]))
  const later = (run: () => void) => { clearTimeout(clicking.current); clicking.current = setTimeout(run, CLICK_MS) }
  const exitBatch = () => { setBatch(false); setPicked([]); setTicked([]) }
  const add = (more: string[]) => {
    const next = pickMore(picked, more)
    if (next.over) toast(t('massets.pickLimit', 300), true)
    setPicked(next.picked)
  }
  const pickAsset = (id: string) => {
    if (!picked.includes(id)) return add([id])
    setPicked(picked.filter((x) => x !== id))
    setTicked(ticked.filter((f) => !assetsUnder(f, assets, folders).some((a) => a.id === id)))
  }
  const pickFolder = (id: string) => {
    const held = assetsUnder(id, assets, folders).map((a) => a.id)
    if (ticked.includes(id)) {
      setTicked(ticked.filter((x) => x !== id))
      setPicked(picked.filter((x) => !held.includes(x)))
    } else {
      setTicked([...ticked, id])
      add(held)
    }
  }
  const pool = filtering ? found : assets
  const allPicked = pool.length > 0 && pool.every((a) => picked.includes(a.id))

  const show = (a: MediaAsset, e: MouseEvent<HTMLElement>) => {
    const row = e.currentTarget.getBoundingClientRect()
    const drawer = e.currentTarget.closest('.cr-drawer')?.getBoundingClientRect()
    later(() => setPreview({ asset: a, left: Math.max(8, (drawer?.right ?? row.right) + 5), top: Math.max(8, Math.min(row.top, innerHeight - POP_HEIGHT)) }))
  }
  const rename = (entry: Entry, name: string | null) => {
    setRenaming(null)
    if (!name) return
    if (entry.asset) void renameAsset(entry.asset.id, name)
    else void renameAssetFolder(entry.folder.id, name)
  }
  const makeFolder = async (parent: string, name: string | null) => {
    setMaking(null)
    if (!name) return
    await addAssetFolder(name, parent || undefined)
    toast(t('massets.createSuccess'))
    if (parent) expand(parent)
  }
  const accepts = (e: DragEvent, id: string) => {
    const types = e.dataTransfer.types
    const ok = types.includes(ASSET_MIME) || (types.includes(ASSET_FOLDER_MIME) && !!dragging.current && dragging.current !== id && canMoveFolder(dragging.current, id))
    if (!ok) return
    e.preventDefault()
    e.stopPropagation()
    setOver(id)
  }
  const drop = (e: DragEvent, id: string) => {
    e.preventDefault()
    e.stopPropagation()
    setOver(null)
    const asset = assets.find((a) => a.id === e.dataTransfer.getData(ASSET_MIME))
    const moved = e.dataTransfer.getData(ASSET_FOLDER_MIME)
    if (asset && placeOf(asset, folders) !== id) void moveAssets([asset.id], id).then(() => toast(t('massets.moved')))
    if (moved && moved !== id && canMoveFolder(moved, id)) void moveAssetFolder(moved, id).then(() => toast(t('massets.moved')))
    expand(id)
  }
  const newFolderRow = (parent: string, depth: number) => making === parent && (
    <div className="cr-tree-row cr-asset-row" style={{ paddingLeft: depth * INDENT + INDENT }}>
      <span className="cr-asset-newrow"><NameInput value={t('massets.newFolder')} onDone={(name) => void makeFolder(parent, name)} /></span>
    </div>
  )

  const row = (entry: Entry, depth: number, trail?: string): ReactNode => {
    const { asset, folder } = entry
    const id = (asset ?? folder).id
    const expanded = !!folder && open.includes(folder.id)
    return (
      <AssetRow
        key={id}
        entry={entry}
        depth={depth}
        expanded={expanded}
        trail={trail}
        batch={batch}
        check={folder ? (ticked.includes(id) ? 'checked' : checkOf(id, picked, assets, folders)) : picked.includes(id) ? 'checked' : 'none'}
        renaming={renaming === id}
        over={!!folder && (over === id || dropHover === id)}
        onClick={(e) => (batch ? (folder ? pickFolder(id) : pickAsset(id)) : folder ? later(() => toggle(id)) : show(asset, e))}
        onRename={(name) => rename(entry, name)}
        onRenameStart={() => { clearTimeout(clicking.current); setRenaming(id) }}
        onPick={() => (folder ? pickFolder(id) : pickAsset(id))}
        onMore={(anchor) => setMenu({ target: entry, anchor })}
        onDragStart={(e) => { dragging.current = folder ? id : null; dragAsset(e, folder ? ASSET_FOLDER_MIME : ASSET_MIME, id, (asset ?? folder).name) }}
        drop={folder ? { onDragOver: (e) => accepts(e, id), onDragLeave: () => setOver(null), onDrop: (e) => drop(e, id) } : undefined}
      >
        {expanded && <>{entriesIn(id, assets, folders).map((e) => row(e, depth + 1))}{newFolderRow(id, depth + 1)}</>}
      </AssetRow>
    )
  }

  const createDefaults = async () => {
    setBusy(true)
    await addDefaultFolders().finally(() => setBusy(false))
    toast(t('massets.createSuccess'))
  }
  const empty = !assets.length && !folders.length && !filtering
  const closeSearch = () => { setSearching(false); setQuery('') }

  return (
    <div className="cr-asset-panel" data-asset-panel>
      <div className="cr-drawer-bar">
        {searching ? (
          <label className="cr-drawer-search">
            <IconSearch />
            <input autoFocus placeholder={t('massets.searchPlaceholder')} value={query} onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); closeSearch() } }} />
            <button title={t('ask.cancel')} onClick={closeSearch}><IconClose size={14} /></button>
          </label>
        ) : (
          <>
            <button className="cr-drawer-icon" title={t('massets.search')} onClick={() => setSearching(true)}><IconSearch /></button>
            <button className={`cr-drawer-icon${batch ? ' is-active' : ''}`} title={t('massets.batch')} onClick={() => (batch ? exitBatch() : setBatch(true))}><IconBatch /></button>
            <button ref={filterRef} className={`cr-drawer-icon${tags.length ? ' is-active' : ''}`} title={t('massets.filter')} onClick={() => setPop('filter')}><IconFilter /></button>
            <span className="cr-gen-fill" />
            <button ref={createRef} className="cr-drawer-icon" title={t('massets.create')} onClick={() => setPop('create')}><IconPlus size={16} /></button>
            <button className="cr-asset-manage" title={t('massets.manage')} onClick={() => useUi.setState({ panel: 'history', library: 'saved' })}><IconManage />{t('massets.manage')}</button>
          </>
        )}
      </div>
      <Popover anchor={createRef.current} open={pop === 'create'} onClose={() => setPop(null)} placement="bottom" className="cr-zoom-menu cr-lib-menu">
        <button onClick={() => { setPop(null); setMaking('') }}>{t('massets.newFolder')}</button>
        <button onClick={() => { setPop(null); openSaveAsset([]) }}>{t('massets.uploadTitle')}</button>
      </Popover>
      {pop === 'filter' && <TagFilter anchor={filterRef.current} value={tags} onApply={setTags} onClose={() => setPop(null)} />}
      {empty && making === null ? (
        <div className="cr-asset-empty">
          <b>{t('massets.noResource')}</b>
          <button className="is-primary" disabled={busy} onClick={() => void createDefaults()}>{t('massets.createDefaults')}</button>
          <button onClick={() => openSaveAsset([])}>{t('massets.uploadTitle')}</button>
        </div>
      ) : filtering && !found.length ? (
        <div className="cr-asset-empty">
          <b>{t('massets.noMatchTitle')}</b>
          <p>{t('massets.noMatchDesc')}</p>
          <button onClick={() => { setQuery(''); setTags([]) }}>{t('massets.clearKeyword')}</button>
        </div>
      ) : (
        <div className="cr-tree">
          {filtering
            ? found.map((a) => row({ asset: a }, 0, folderPath(placeOf(a, folders)).map((f) => f.name).join(' / ')))
            : entriesIn(undefined, assets, folders).map((e) => row(e, 0))}
          {!filtering && newFolderRow('', -1)}
        </div>
      )}
      {batch && (
        <BatchBar picked={picked} ticked={ticked} all={allPicked} onAll={() => add(pool.map((a) => a.id))} onClear={() => { setPicked([]); setTicked([]) }} onExit={exitBatch} />
      )}
      {menu && (
        <AssetMenu
          target={menu.target}
          anchor={menu.anchor}
          onClose={() => setMenu(null)}
          onRename={() => setRenaming((menu.target.asset ?? menu.target.folder).id)}
          onSubfolder={(parent) => { expand(parent); setMaking(parent) }}
        />
      )}
      {preview && <AssetPreview asset={preview.asset} left={preview.left} top={preview.top} onClose={() => setPreview(null)} />}
    </div>
  )
}
