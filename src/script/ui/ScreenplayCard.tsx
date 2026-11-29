import { useEffect, useState } from 'react'

import { useBot } from '../../agent/bot'
import { t } from '../../platform/i18n'
import { kindOf, parse, pending, useEditing, useHandoffError } from '../screenplay'
import type { NodeOf } from '../../canvas/store'
import { Markdown } from '../../ui/Markdown'
import { IconPen } from '../../tools/ui/icons'
import '../../styles/storyboard.css'

const ERROR_MS = 5000

export function HandoffError({ id }: { id: string }) {
  const text = useHandoffError((s) => (s.id === id ? s.text : ''))
  const clear = () => useHandoffError.setState({ id: null, text: '' })
  useEffect(() => {
    if (!text) return
    const timer = setTimeout(clear, ERROR_MS)
    return () => clearTimeout(timer)
  }, [text])
  return text ? <div className="cr-node-error nodrag" title={text} onClick={clear}>{text}</div> : null
}

export function ScreenplayCard({ node }: { node: NodeOf<'script'> }) {
  const [pick, setPick] = useState<string | null>(null)
  const list = parse(node.data.text)
  const shown = list.find((s) => s.name === pick) ?? list[0]
  const episodes = list.filter((s) => s.name && kindOf(s.name) === 'episode').length
  const changed = pending(node).length
  const writing = useBot((s) => !!s.chats.find((c) => c.id === s.chatId)?.busy && !!s.messages.at(-1)?.blocks.some((b) => b.type === 'tool_use' && b.input?.id === node.id))
  return (
    <div className="cr-sp-card" onDoubleClick={() => useEditing.setState({ id: node.id })}>
      <button className="cr-sp-card-edit nodrag" onClick={() => useEditing.setState({ id: node.id })}><IconPen size={14} />{t('screenplay.edit')}</button>
      <p className="cr-sp-card-title">{node.data.name}</p>
      <small className="cr-sp-card-sum">
        {t('screenplay.summary', episodes)}
        {changed > 0 && <em>{t('screenplay.toReview', changed)}</em>}
        {writing && <span className="cr-sp-writing">{t('screenplay.writing')}</span>}
      </small>
      <div className="cr-sp-card-body">
        <nav className="cr-sp-card-toc nodrag nopan nowheel">
          {list.map((s) => <button key={s.name} className={s === shown ? 'is-active' : ''} onClick={() => setPick(s.name)}>{s.name || t('screenplay.intro')}</button>)}
        </nav>
        <i className="cr-sp-card-rule" />
        <div className="cr-sp-card-text">
          {shown?.name && <b>{shown.name}</b>}
          <Markdown text={shown?.body ?? ''} />
        </div>
      </div>
    </div>
  )
}
