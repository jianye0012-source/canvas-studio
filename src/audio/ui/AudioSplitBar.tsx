import { useState } from 'react'

import { customSplit } from '../audioSplit'
import { t } from '../../platform/i18n'
import type { ReelNode } from '../../canvas/store'
import { IconClose } from '../../ui/icons'
import { useTool } from '../../tools/mode'
import '../../styles/video-tools.css'

export function AudioSplitBar({ node, src }: { node: ReelNode; src: string }) {
  const close = useTool((s) => s.close)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const go = () => {
    setBusy(true)
    setError('')
    customSplit(node, src, text.trim()).then(close, (e) => { setBusy(false); setError(e instanceof Error ? e.message : String(e)) })
  }
  return (
    <>
      <button className="cr-tb-btn" onClick={close}><IconClose size={16} /><span>{t('media.split.custom')}</span></button>
      <input
        className="cr-tb-text cr-mt-split"
        autoFocus
        placeholder={t('media.split.hint')}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && text.trim() && !busy) go() }}
      />
      {error && <span className="cr-tb-chip cr-mt-error" title={error}>{t('media.split.failed')}</span>}
      <button className="cr-tb-save" disabled={busy || !text.trim()} onClick={go}>{busy ? t('media.split.busy') : t('media.split.confirm')}</button>
    </>
  )
}
