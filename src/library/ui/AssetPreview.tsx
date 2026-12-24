import { createPortal } from 'react-dom'

import { t } from '../../platform/i18n'
import { assetLook, assetMedia, assetPrompt, type MediaAsset } from '../assets'
import { useEscape } from '../../ui/escape'
import { IconAudio, IconClose, IconCopy, IconScript, IconText } from '../../ui/icons'
import { toast } from '../../ui/Toast'
import { useToCanvas } from './assetActions'

const ICONS = { audio: IconAudio, text: IconText, script: IconScript }

const pad = (n: number) => String(n).padStart(2, '0')

export const stamp = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function AssetMediaView({ asset }: { asset: MediaAsset }) {
  const look = assetLook(asset)
  const src = asset.cover ?? assetMedia(asset)[0]?.src
  if (look === 'audio' || look === 'text' || look === 'script') {
    const Icon = ICONS[look]
    return <div className="cr-asset-media is-icon"><Icon size={56} /></div>
  }
  if (look === 'video' && src) return <div className="cr-asset-media"><video key={src} src={src} controls preload="metadata" /></div>
  if (look === 'image' && src) return <div className="cr-asset-media"><img src={src} /></div>
  return <div className="cr-asset-media is-icon">{t('massets.noPreview')}</div>
}

function AssetInfo({ asset }: { asset: MediaAsset }) {
  const prompt = assetPrompt(asset)
  const copy = () => void navigator.clipboard.writeText(prompt).then(() => toast(t('massets.copied')))
  return (
    <div className="cr-asset-info">
      <p><span>{t('massets.createdAt')}</span><b>{stamp(asset.created)}</b></p>
      {prompt && (
        <section>
          <header><span>{t('massets.genInfo')}</span><button title={t('massets.copyPrompt')} onClick={copy}><IconCopy size={14} /></button></header>
          <p className="cr-asset-prompt">{prompt}</p>
        </section>
      )}
    </div>
  )
}

export function AssetPreview({ asset, left, top, onClose }: { asset: MediaAsset; left: number; top: number; onClose: () => void }) {
  const toCanvas = useToCanvas()
  useEscape(onClose)
  return createPortal(
    <>
      <div className="cr-asset-pop-mask" onPointerDown={onClose} />
      <div className="cr-asset-pop" style={{ left, top }}>
        <button className="cr-asset-pop-x" title={t('massets.closePreview')} onClick={onClose}><IconClose size={14} /></button>
        <AssetMediaView asset={asset} />
        <b className="cr-asset-pop-name">{asset.name || t('massets.unnamed')}</b>
        <AssetInfo asset={asset} />
        <footer><button className="is-primary" onClick={() => { toCanvas([asset]); onClose() }}>{t('massets.toCanvas')}</button></footer>
      </div>
    </>,
    document.body,
  )
}
