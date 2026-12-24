import { useEffect, useRef, useState } from 'react'

import { t } from '../../platform/i18n'
import { addAssetFolder, canNest, folderPath, loadAssetLibrary, renameAssetFolder, tagLabel, tagList, useAssetLibrary } from '../assetLibrary'
import { loadAssets, matchesAsset, renameAsset, useAssets, type MediaAsset } from '../assets'
import { assetsUnder, checkOf, entriesIn, pickMore, type Entry } from '../assetTree'
import { IconCheck, IconChevronRight, IconClose, IconMore, IconPlus, IconSearch } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { toast } from '../../ui/Toast'
import { useToCanvas } from './assetActions'
import { openSaveAsset } from './AssetDialogs'
import { AssetDetail } from './AssetDetail'
import { AssetMenu } from './AssetMenu'
import { BatchBar } from './BatchBar'
import { FolderDialog, NewTag } from './AssetPickers'
import { NameInput } from './AssetRow'
import { AssetThumb } from './AssetThumb'
import { FolderGlyph } from './folderIcons'

const RENAME_MAX = 20

export interface AssetSelect { on: (a: MediaAsset) => boolean; dim: (a: MediaAsset) => boolean; toggle: (a: MediaAsset) => void }

export function AssetGrid({ close, select }: { close: () => void; select?: AssetSelect }) {
  const assets = useAssets((s) => s.assets)
  const folders = useAssetLibrary((s) => s.folders)
  useAssetLibrary((s) => s.tags)
  const toCanvas = useToCanvas()
  const [path, setPath] = useState<string | undefined>()
  const [tag, setTag] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [adding, setAdding] = useState(false)
  const [making, setMaking] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [ticked, setTicked] = useState<string[]>([])
  const [detail, setDetail] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ entry: Entry; anchor: HTMLElement } | null>(null)
  const [create, setCreate] = useState(false)
  const createRef = useRef<HTMLButtonElement>(null)
  useEffect(() => { void loadAssets(); void loadAssetLibrary() }, [])

  const filtering = !!query.trim() || !!tag
  const found = assets.filter((a) => matchesAsset(a, query, tag ? [tag] : [])).sort((x, y) => y.created - x.created)
  const entries: Entry[] = filtering ? found.map((a) => ({ asset: a })) : entriesIn(path, assets, folders)
  const shownAssets = entries.flatMap((e) => (e.asset ? [e.asset] : []))
  const batch = picked.length + ticked.length > 0
  const open = (id: string | undefined) => { setPath(id); setQuery(''); setSearching(false) }
  const add = (more: string[]) => {
    const next = pickMore(picked, more)
    if (next.over) toast(t('massets.pickLimit', 300), true)
    setPicked(next.picked)
  }
  const pick = (e: Entry) => {
    if (e.asset && !picked.includes(e.asset.id)) return add([e.asset.id])
    if (e.asset) {
      setPicked(picked.filter((x) => x !== e.asset.id))
      return setTicked(ticked.filter((f) => !assetsUnder(f, assets, folders).includes(e.asset)))
    }
    const held = assetsUnder(e.folder.id, assets, folders).map((a) => a.id)
    if (ticked.includes(e.folder.id)) {
      setTicked(ticked.filter((x) => x !== e.folder.id))
      setPicked(picked.filter((x) => !held.includes(x)))
    } else {
      setTicked([...ticked, e.folder.id])
      add(held)
    }
  }
  const face = (e: Entry) => {
    if (e.folder && (select || !batch)) return open(e.folder.id)
    if (select) return select.toggle(e.asset!)
    return batch ? pick(e) : setDetail(e.asset!.id)
  }
  const applied = (list: MediaAsset[]) => { toCanvas(list); close() }
  const makeFolder = async (name: string) => {
    await addAssetFolder(name, making || undefined)
    setMaking(null)
    toast(t('massets.createSuccess'))
  }
  const rename = (e: Entry, name: string | null) => {
    setRenaming(null)
    if (!name) return
    if (e.asset) void renameAsset(e.asset.id, name)
    else void renameAssetFolder(e.folder.id, name)
  }
  const chips = (
    <div className="cr-assetgrid-chips">
      {[null, ...tagList()].map((x) => <button key={x ?? 'all'} className={tag === x ? 'is-active' : ''} onClick={() => setTag(x)}>{x ? tagLabel(x) : t('massets.all')}</button>)}
      {!select && !path && adding && <NewTag onCreate={() => {}} onDone={() => setAdding(false)} />}
      {!select && !path && !adding && <button className="cr-assetgrid-newtag" onClick={() => setAdding(true)}><IconPlus size={14} />{t('massets.newTag')}</button>}
    </div>
  )

  const card = (e: Entry) => {
    const { asset, folder } = e
    const id = (asset ?? folder).id
    const check = select ? (asset && select.on(asset) ? 'checked' : 'none')
      : folder ? (ticked.includes(id) ? 'checked' : checkOf(id, picked, assets, folders)) : picked.includes(id) ? 'checked' : 'none'
    const dim = !!select && !!asset && check === 'none' && select.dim(asset)
    return (
      <div key={id} className={`cr-assetgrid-card${check !== 'none' ? ' is-picked' : ''}${dim ? ' is-dim' : ''}`}>
        <button className="cr-assetgrid-face" onClick={() => face(e)}>
          {folder ? <FolderGlyph icon={folder.cover} size={96} /> : <AssetThumb asset={asset} size={148} />}
        </button>
        {(!select || asset) && (
          <button className={`cr-assetgrid-check${check !== 'none' ? ' is-on' : ''}`} role="checkbox" aria-checked={check === 'checked'} onClick={() => (select ? select.toggle(asset!) : pick(e))}>
            {check === 'checked' ? <IconCheck size={12} /> : check === 'some' && '–'}
          </button>
        )}
        <div className="cr-assetgrid-name">
          {renaming === id ? <NameInput value={(asset ?? folder).name} max={RENAME_MAX} onDone={(name) => rename(e, name)} /> : <p>{(asset ?? folder).name || t('massets.unnamed')}</p>}
          {!select && !batch && renaming !== id && <button title={t('massets.more')} onClick={(ev) => setMenu({ entry: e, anchor: ev.currentTarget })}><IconMore size={14} /></button>}
        </div>
      </div>
    )
  }

  return (
    <div className="cr-assetgrid">
      <div className="cr-assetgrid-head">
        {path ? (
          <div className="cr-assetgrid-crumbs">
            <button onClick={() => open(undefined)}>{t('massets.library')}</button>
            {folderPath(path).map((f, i, all) => (
              <span key={f.id}><IconChevronRight size={14} />{i === all.length - 1 ? <b>{f.name}</b> : <button onClick={() => open(f.id)}>{f.name}</button>}</span>
            ))}
          </div>
        ) : chips}
        <span className="cr-gen-fill" />
        {searching ? (
          <label className="cr-drawer-search cr-assetgrid-search">
            <IconSearch />
            <input autoFocus placeholder={t('massets.searchPlaceholder')} value={query} onChange={(ev) => setQuery(ev.target.value)} />
            <button title={t('ask.cancel')} onClick={() => { setQuery(''); setSearching(false) }}><IconClose size={13} /></button>
          </label>
        ) : <button className="cr-drawer-icon" title={t('massets.search')} onClick={() => setSearching(true)}><IconSearch /></button>}
        {!select && <button ref={createRef} className="cr-assetgrid-new" onClick={() => setCreate(true)}><IconPlus size={14} />{t('massets.createNew')}</button>}
      </div>
      {path && chips}
      <Popover anchor={createRef.current} open={create} onClose={() => setCreate(false)} placement="bottom" className="cr-zoom-menu cr-lib-menu">
        <button disabled={!canNest(path)} onClick={() => { setCreate(false); setMaking(path ?? '') }}>{t('massets.newFolder')}</button>
        <button onClick={() => { setCreate(false); openSaveAsset([]) }}>{t('massets.uploadTitle')}</button>
      </Popover>
      <div className="cr-assetgrid-body">
        {!entries.length ? (
          <div className="cr-asset-empty">
            <b>{t(filtering ? 'massets.noMatchingAsset' : 'massets.noAssetYet')}</b>
            {filtering && <p>{t('massets.noMatchDesc')}</p>}
            {filtering
              ? <button onClick={() => { setQuery(''); setSearching(false); setTag(null) }}>{t('massets.clearKeyword')}</button>
              : !select && <button onClick={() => openSaveAsset([])}>{t('massets.uploadTitle')}</button>}
          </div>
        ) : <div className="cr-assetgrid-grid">{entries.map(card)}</div>}
      </div>
      {batch && (
        <BatchBar picked={picked} ticked={ticked} all={shownAssets.length > 0 && shownAssets.every((a) => picked.includes(a.id))}
          onAll={() => add(shownAssets.map((a) => a.id))} onClear={() => { setPicked([]); setTicked([]) }} onExit={() => { setPicked([]); setTicked([]) }} onApplied={close} />
      )}
      {menu && (
        <AssetMenu target={menu.entry} anchor={menu.anchor} onClose={() => setMenu(null)} onApplied={close}
          onRename={() => setRenaming((menu.entry.asset ?? menu.entry.folder).id)} onSubfolder={(id) => setMaking(id)} />
      )}
      {making !== null && <FolderDialog onSubmit={makeFolder} onClose={() => setMaking(null)} />}
      {detail && <AssetDetail list={shownAssets} first={detail} onAdd={(a) => applied([a])} onClose={() => setDetail(null)} />}
    </div>
  )
}
