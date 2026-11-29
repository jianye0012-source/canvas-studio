import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../../platform/i18n'
import type { Asset, AssetKind } from '../script'
import { useReel, type NodeOf } from '../../canvas/store'
import { IconClose, IconExpand, IconMore, IconPlus } from '../../ui/icons'
import { Lightbox } from '../../ui/Lightbox'
import { Popover } from '../../ui/Popover'
import { MenuList, useAssetActions } from './AssetActions'
import { RenameDialog, roleOf } from './AssetEdit'
import { renameAsset, saveAsset, textHits, type Hit } from '../assetOps'
import { assetImage, assetImageNode } from '../stages'
import { overlayOpen } from '../overlays'

interface Props { node: NodeOf<'script'>; kind: AssetKind; asset: Asset; onJump: (id: string) => void; onClose: () => void }

export function AssetPanel({ node, kind, asset, onJump, onClose }: Props) {
  const nodes = useReel((s) => s.nodes)
  const root = useRef<HTMLElement>(null)
  const more = useRef<HTMLButtonElement>(null)
  const [menu, setMenu] = useState(false)
  const [zoom, setZoom] = useState(false)
  const [name, setName] = useState(asset.name)
  const [description, setDescription] = useState(asset.description)
  const [hits, setHits] = useState<Hit[] | null>(null)
  const { items, dialogs } = useAssetActions(node, kind, asset, onJump)
  const image = assetImage(nodes, node.id, asset.id)
  const busy = !!assetImageNode(nodes, node.id, asset.id)?.data.job
  const role = roleOf(kind)

  useEffect(() => root.current?.focus(), [])

  const rename = () => {
    const next = name.trim()
    if (!next || next === asset.name) return setName(asset.name)
    const found = textHits(node.data.script!, asset.name)
    if (found.length) return setHits(found)
    renameAsset(node.id, kind, asset, next)
  }
  const answer = (ok: boolean) => {
    if (ok) renameAsset(node.id, kind, asset, name.trim())
    else setName(asset.name)
    setHits(null)
  }

  return createPortal(
    <div className="cr-ae-mask" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <aside
        ref={root}
        tabIndex={-1}
        className="cr-ae-drawer"
        onKeyDown={(e) => { if (e.key === 'Escape' && overlayOpen()) return; e.stopPropagation(); if (e.key === 'Escape') onClose() }}
        onPaste={(e) => e.stopPropagation()}
      >
        <header><b>{t('assetedit.editTitle', role)}</b><button className="cr-sc-close" title={t('shots.close')} onClick={onClose}><IconClose size={16} /></button></header>
        <div className="cr-ae-scroll">
          <label>{t('assetedit.imageLabel', role)}</label>
          <div className={`cr-ae-image${image || busy ? '' : ' is-empty'}`}>
            {image ? <img src={image} alt={asset.name} draggable={false} /> : busy ? <i className="cr-spinner" /> : (
              <button className="cr-ae-pick" onClick={items[0].act}><IconPlus size={20} /><span>{t('assetedit.pickPlaceholder', role)}</span></button>
            )}
            <div className="cr-ae-tools">
              {image && <button title={t('assetedit.preview')} onClick={() => setZoom(true)}><IconExpand size={14} /></button>}
              <button ref={more} title={t('assetedit.more')} onClick={() => setMenu(true)}><IconMore /></button>
            </div>
          </div>
          <label htmlFor="cr-ae-name">{t('assetedit.nameLabel', role)}</label>
          <div className="cr-ae-name">
            <input id="cr-ae-name" value={name} placeholder={t('assetedit.nameLabel', role)} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') rename() }} />
            {name !== asset.name && <button title={t('assetedit.saveName', role)} onMouseDown={(e) => e.preventDefault()} onClick={rename}>{t('shots.save')}</button>}
          </div>
          <label htmlFor="cr-ae-desc">{t('assetedit.descLabel', role)}{description !== asset.description && <small>{t('shots.autoSave')}</small>}</label>
          <textarea
            id="cr-ae-desc"
            value={description}
            placeholder={t('assetedit.descLabel', role)}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={() => { if (description !== asset.description) saveAsset(node.id, kind, { ...asset, description }) }}
          />
        </div>
        <Popover anchor={more.current} open={menu} onClose={() => setMenu(false)} placement="bottom" className="cr-sc-pop cr-sc-menu">
          <MenuList items={items} onPick={() => setMenu(false)} />
        </Popover>
      </aside>
      {dialogs}
      {hits && <RenameDialog hits={hits} from={asset.name} to={name.trim()} onAnswer={answer} />}
      {zoom && image && <Lightbox src={image} kind="image" onClose={() => setZoom(false)} />}
    </div>,
    document.body,
  )
}
