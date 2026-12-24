import { isViewUrl, previewUrl } from '../../canvas/thumbs'
import { t } from '../../platform/i18n'
import { assetLook, type MediaAsset } from '../assets'
import { IconAudio, IconPlay, IconScript, IconText } from '../../ui/icons'

const ICONS = { audio: IconAudio, text: IconText, script: IconScript }

function VideoCover({ src, width }: { src: string; width: number }) {
  return isViewUrl(src) ? <img src={previewUrl(src, width, 1)} loading="lazy" draggable={false} /> : <video src={src} muted preload="metadata" />
}

export function AssetThumb({ asset, size }: { asset: MediaAsset; size: number }) {
  const look = assetLook(asset)
  const box = { width: size, height: size }
  if (look === 'audio' || look === 'text' || look === 'script') {
    const Icon = ICONS[look]
    return <span className="cr-asset-thumb is-icon" style={box}><Icon size={Math.max(14, Math.round(size * 0.55))} /></span>
  }
  if (look === 'none') return <span className="cr-asset-thumb is-empty" style={box}>{t('massets.noCover')}</span>
  return (
    <span className="cr-asset-thumb" style={box}>
      {look === 'video' ? <VideoCover src={asset.cover!} width={Math.max(80, size * 2)} /> : <img src={asset.cover} loading="lazy" draggable={false} />}
      {look === 'video' && <i><IconPlay size={Math.max(14, Math.round(size * 0.45))} /></i>}
    </span>
  )
}
