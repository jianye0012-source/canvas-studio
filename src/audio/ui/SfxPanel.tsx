import { useState } from 'react'

import { deriveOp } from '../../canvas/derive'
import { t } from '../../platform/i18n'
import { soundQuery, stemName } from '../sfx'
import type { ReelNode } from '../../canvas/store'
import { IconArrowUp, IconClose } from '../../ui/icons'
import { useTool } from '../../tools/mode'
import '../../styles/audio.css'

export function SfxPanel({ node }: { node: ReelNode }) {
  const close = useTool((s) => s.close)
  const [text, setText] = useState('')
  const [rest, setRest] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ready = !!text.trim() && !busy
  const go = () => {
    const label = text.trim()
    setBusy(true)
    setError('')
    soundQuery(label).then((sound) => {
      close()
      deriveOp(node, { type: 'separate', stem: 'sfx', sound }, stemName('sfx', node.data.name), 'audio')
      if (rest) deriveOp(node, { type: 'separate', stem: 'residual', sound }, t('sfx.rest', label), 'audio')
    }, (e) => { setBusy(false); setError(e instanceof Error ? e.message : String(e)) })
  }
  return (
    <div className="cr-sfx">
      <textarea autoFocus rows={3} value={text} disabled={busy} placeholder={t('sfx.placeholder')} onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (ready) go() } }} />
      {error && <div className="cr-tp-note is-error">{error}</div>}
      <footer>
        <label><input type="checkbox" checked={rest} disabled={busy} onChange={(e) => setRest(e.target.checked)} />{t('sfx.keepRest')}</label>
        <button className="cr-sfx-icon" title={t('tb.close')} aria-label={t('sfx.close')} disabled={busy} onClick={close}><IconClose size={14} /></button>
        <button
          className="cr-sfx-go"
          title={t('tools.generate')}
          aria-label={t('sfx.submit')}
          disabled={!ready}
          onClick={go}
        >
          {busy ? <span className="cr-spinner cr-spinner-sm" /> : <IconArrowUp size={14} />}
        </button>
      </footer>
    </div>
  )
}
