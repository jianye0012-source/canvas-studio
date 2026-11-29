import { useState } from 'react'

import { t } from '../../platform/i18n'
import { addVersion, clearDraft, enterText, setTool, stageVersion, useOpening } from '../store'
import { mergeText } from '../text'
import { toast } from '../../ui/Toast'
import { IconAddText, IconAdjust, IconSelect, IconSeparate } from './icons'

export function StageTools() {
  const unmerged = useOpening((s) => !!s.draftOf && s.draftOf === s.selected)
  const layered = useOpening((s) => !!stageVersion(s)?.scene)
  return (
    <div className="cr-op-tools">
      <button className="is-active" title={t('op.toolSelect')}><IconSelect /></button>
      <button onClick={enterText}><IconAddText /><span>{t('op.toolAddText')}</span>{unmerged && <i className="cr-op-dot" />}</button>
      <button onClick={() => setTool('adjust')}><IconAdjust /><span>{t('op.toolAdjust')}</span></button>
      <button onClick={() => setTool('layer')}><IconSeparate /><span>{t('op.toolLayerSeparate')}</span>{layered && <i className="cr-op-dot" />}</button>
    </div>
  )
}

export function MergeBar() {
  const ready = useOpening((s) => s.texts.some((x) => x.text.trim()) || !!s.overlay)
  const [busy, setBusy] = useState(false)
  const merge = async () => {
    const s = useOpening.getState()
    const v = stageVersion(s)
    if (!v) return
    setBusy(true)
    try {
      const { url } = await mergeText(v.url, s.texts, s.overlay)
      clearDraft()
      addVersion({ source: 'text', kind: 'image', url, base: v.url, origin: v.origin })
      toast(t('op.versionSaved'))
    } catch (e) {
      toast(e instanceof Error ? e.message : t('op.uploadFailed'), true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="cr-op-bar">
      <p>{t('op.textMergeHint')}</p>
      <button className="cr-op-bar-go" disabled={busy || !ready} onClick={() => void merge()}>{busy ? <span className="cr-spinner cr-spinner-sm" /> : t('op.merge')}</button>
    </div>
  )
}
