import { useState } from 'react'
import { createPortal } from 'react-dom'

import { useUi } from '../../canvas/ui/uiState'
import { t } from '../../platform/i18n'
import { assetLook, assetMedia, type MediaAsset } from '../assets'
import { useEscape } from '../../ui/escape'
import { IconChevronRight, IconClose, IconDownload, IconPlus, IconTrash, KIND_ICONS } from '../../ui/icons'
import { deleteAsset, downloadAssets } from './assetActions'
import { stamp } from './AssetPreview'

interface Props { list: MediaAsset[]; first: string; onAdd: (a: MediaAsset) => void; onClose: () => void }

function Stage({ asset }: { asset: MediaAsset }) {
  const look = assetLook(asset)
  const src = assetMedia(asset)[0]?.src ?? asset.cover
  if (look === 'video' && src) return <video key={src} src={src} controls autoPlay loop />
  if (look === 'image' && src) return <img src={src} draggable={false} />
  const Icon = KIND_ICONS[asset.items[0]?.type ?? 'text']
  return <div className="cr-hist-view-audio"><Icon size={40} />{look === 'audio' && src && <audio key={src} src={src} controls />}</div>
}

export function AssetDetail({ list, first, onAdd, onClose }: Props) {
  const [id, setId] = useState(first)
  const toAgent = useUi((s) => s.pickTo === 'agent')
  const at = list.findIndex((a) => a.id === id)
  const asset = list[at]
  useEscape(onClose)
  if (!asset) return null
  const step = (by: number) => { if (list[at + by]) setId(list[at + by].id) }
  return createPortal(
    <div className="cr-lightbox cr-hist-view cr-asset-detail" onClick={onClose}>
      <figure onClick={(e) => e.stopPropagation()}>
        <Stage asset={asset} />
        <figcaption>
          <b title={asset.name}>{asset.name || t('massets.unnamed')}</b>
          <small>{t('massets.createdAt')} {stamp(asset.created)}</small>
          <span className="cr-gen-fill" />
          <button onClick={() => onAdd(asset)}><IconPlus size={14} />{t(toAgent ? 'massets.add' : 'massets.toCanvas')}</button>
          <button title={t('massets.download')} onClick={() => downloadAssets([asset])}><IconDownload size={14} /></button>
          <button className="is-danger" title={t('massets.delete')} onClick={() => void deleteAsset(asset, t('massets.deleteMaterial')).then((gone) => gone && onClose())}>
            <IconTrash size={14} />
          </button>
        </figcaption>
      </figure>
      {list[at - 1] && <button className="cr-lightbox-step is-prev" title={t('massets.previous')} onClick={(e) => { e.stopPropagation(); step(-1) }}><IconChevronRight size={22} /></button>}
      {list[at + 1] && <button className="cr-lightbox-step" title={t('massets.next')} onClick={(e) => { e.stopPropagation(); step(1) }}><IconChevronRight size={22} /></button>}
      <button className="cr-lightbox-close" title={t('massets.close')} onClick={onClose}><IconClose size={22} /></button>
    </div>,
    document.body,
  )
}
