import { useState } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../platform/i18n'
import { soundQuery } from '../audio/sfx'
import { IconClose } from '../ui/icons'
import '../styles/audio.css'

export function SfxDialog({ onSubmit, onClose }: { onSubmit: (sound: string) => void; onClose: () => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ready = !!text.trim() && !busy
  const go = () => {
    setBusy(true)
    setError('')
    soundQuery(text.trim()).then(onSubmit, (e) => { setBusy(false); setError(e instanceof Error ? e.message : String(e)) })
  }
  return createPortal(
    <div className="cr-dialog-mask" onClick={onClose}>
      <div className="cr-dialog cr-sfx-dialog" onClick={(e) => e.stopPropagation()}>
        <header><b>{t('edit.keep.sfx')}</b><button className="cr-sfx-icon" title={t('tb.close')} onClick={onClose}><IconClose size={16} /></button></header>
        <textarea autoFocus rows={4} value={text} disabled={busy} placeholder={t('sfx.placeholder')} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (ready) go() } }} />
        {error && <div className="cr-tp-note is-error">{error}</div>}
        <footer>
          <button className="cr-sfx-text" onClick={onClose}>{t('sfx.cancel')}</button>
          <button className="cr-sfx-text is-go" disabled={!ready} onClick={go}>{busy ? <span className="cr-spinner cr-spinner-sm" /> : t('sfx.confirm')}</button>
        </footer>
      </div>
    </div>,
    document.body,
  )
}
