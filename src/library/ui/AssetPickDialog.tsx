import { createPortal } from 'react-dom'
import { useState } from 'react'

import { nodeById, useReel } from '../../canvas/store'
import { REF_KINDS, refRoom } from '../../generation/refs'
import { t } from '../../platform/i18n'
import { useEscape } from '../../ui/escape'
import { IconClose } from '../../ui/icons'
import { toast } from '../../ui/Toast'
import { atCapacity, pickSegments, pickVerdict, type Room } from '../assetPick'
import type { MediaAsset } from '../assets'
import { AssetGrid } from './AssetGrid'
import '../../styles/library.css'
import '../../styles/media-assets.css'

interface Props { target: string; onConfirm: (list: MediaAsset[]) => void; onClose: () => void }

export function AssetPickDialog({ target, onConfirm, onClose }: Props) {
  useReel((s) => s.edges)
  const [picked, setPicked] = useState<MediaAsset[]>([])
  useEscape(onClose)
  const node = nodeById(target)
  if (!node) return null
  const room = Object.fromEntries(REF_KINDS.map((k) => [k, refRoom(node, k)])) as Room
  const segments = pickSegments(picked, room)
  const toggle = (a: MediaAsset) => {
    if (picked.some((x) => x.id === a.id)) return setPicked(picked.filter((x) => x.id !== a.id))
    const verdict = pickVerdict(a, picked, room)
    if (verdict !== 'ok') return toast(t(verdict === 'limit' ? 'massets.refLimit' : 'massets.refUnsupported'), true)
    setPicked([...picked, a])
  }
  return createPortal(
    <div className="cr-dialog-mask" onClick={onClose}>
      <div className="cr-hist cr-libdlg cr-assetpick" onClick={(e) => e.stopPropagation()}>
        <div className="cr-libdlg-pane">
          <header className="cr-hist-head">
            <b>{t('massets.pickTitle')}</b>
            <span className="cr-gen-fill" />
            <button className="cr-chars-icon" title={t('massets.close')} onClick={onClose}><IconClose size={16} /></button>
          </header>
          <AssetGrid close={onClose} select={{ on: (a) => picked.some((x) => x.id === a.id), dim: (a) => pickVerdict(a, picked, room) !== 'ok', toggle }} />
          <footer className="cr-hist-foot">
            <span className={`cr-hist-count${atCapacity(segments) ? ' is-full' : ''}`}>
              {segments.length <= 1
                ? t('massets.pickCount', picked.length, segments[0]?.max ?? 0)
                : segments.map((s) => t('massets.pickSegment', t(`hist.kind.${s.kind}`), s.selected, s.max)).join(' · ')}
            </span>
            <span className="cr-gen-fill" />
            <button className="cr-hist-act" onClick={onClose}>{t('ask.cancel')}</button>
            <button className="cr-hist-act is-primary" disabled={!picked.length} onClick={() => onConfirm(picked)}>{t('massets.pickConfirm')}</button>
          </footer>
        </div>
      </div>
    </div>,
    document.body,
  )
}
