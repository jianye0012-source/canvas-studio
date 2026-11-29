import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../../platform/i18n'
import { loadHistory, useHistory } from '../../library/library'
import { useEscape } from '../../ui/escape'
import { IconClose } from '../../ui/icons'
import { attempt } from '../../ui/Toast'

export function HistoryPicker({ onPick, onClose }: { onPick: (src: string) => void; onClose: () => void }) {
  const entries = useHistory((s) => s.entries).filter((e) => e.kind === 'image')
  const [loading, setLoading] = useState(true)
  useEscape(onClose)
  useEffect(() => { attempt(loadHistory().finally(() => setLoading(false))) }, [])
  return createPortal(
    <div className="cr-op-modal-mask" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="cr-op-history" role="dialog" aria-label={t('op.imageHistory')}>
        <header><b>{t('op.imageHistory')}</b><button aria-label={t('ask.cancel')} onClick={onClose}><IconClose size={16} /></button></header>
        {loading && !entries.length ? <div className="cr-op-history-empty"><span className="cr-spinner cr-spinner-sm" /></div> : (
          <div className="cr-op-history-grid">
            {entries.map((e) => <button key={e.src} title={e.name} onClick={() => onPick(e.src)}><img src={e.src} alt="" loading="lazy" draggable={false} /></button>)}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
