import { useEffect } from 'react'

import { t } from '../../platform/i18n'
import { notInstalled } from '../generate'
import { modelOf, MODELS, isSpeech, useModelsChecked } from '../models'
import { useReel, type ReelNode } from '../../canvas/store'
import { nodeStyle } from '../styleNode'
import { altModel, unusedRefs, useRefNotice } from '../refs'
import '../../styles/generation.css'

const NOTICE_MS = 3000

export function ModelWarning({ node }: { node: ReelNode }) {
  useModelsChecked()
  const missing = notInstalled(node)
  if (!missing.length) return null
  const speech = isSpeech(node.data.model)
  const alt = MODELS.find((m) => m.kind === node.type && m.id !== node.data.model && (node.type !== 'audio' || (speech && isSpeech(m.id))) && !notInstalled(node, m.id).length)
  return (
    <span className="cr-chip cr-chip-warn" title={missing.join('\n')}>
      {t('models.notInstalled', missing[0])}
      {alt && <button onClick={() => useReel.getState().patch(node.id, { model: alt.id })}>{t('refs.switchTo', alt.label)}</button>}
    </span>
  )
}

export function StyleWarning({ node }: { node: ReelNode }) {
  useReel((s) => s.edges)
  const style = node.type === 'image' ? nodeStyle(node) : undefined
  if (!style?.lora || node.data.op) return null
  const base = style.base && style.base !== node.data.model ? modelOf(style.base) : undefined
  if (!base) return null
  return (
    <span className="cr-chip cr-chip-warn">
      {t('materials.loraBase', base.label)}
      <button onClick={() => useReel.getState().patch(node.id, { model: base.id })}>{t('refs.switchTo', base.label)}</button>
    </span>
  )
}

export function UnusedRefs({ node }: { node: ReelNode }) {
  useReel((s) => s.edges)
  const unused = unusedRefs(node)
  if (!unused.length) return null
  const { kind, count, limit } = unused[0]
  const alt = limit ? undefined : altModel(node, kind)
  const one = count === 1 ? '.one' : ''
  const label = t(`refs.kind.${kind}${one}`)
  const text = limit ? t(`refs.overLimit${limit === 1 ? '.one' : ''}`, count, label, limit) : t(`refs.ignored${one}`, modelOf(node.data.model)?.label ?? '', count, label)
  return (
    <span className="cr-chip cr-chip-warn" title={text}>
      {text}
      {alt && <button onClick={() => useReel.getState().patch(node.id, { model: alt.id })}>{t('refs.switchTo', alt.label)}</button>}
    </span>
  )
}

export function RefNotice() {
  const { text, at } = useRefNotice()
  useEffect(() => {
    if (!text) return
    const id = setTimeout(() => useRefNotice.setState({ text: '' }), NOTICE_MS)
    return () => clearTimeout(id)
  }, [text, at])
  return text ? <div className="cr-ref-notice">{text}</div> : null
}
