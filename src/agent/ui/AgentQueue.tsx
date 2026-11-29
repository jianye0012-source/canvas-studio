import { useState } from 'react'

import { dropQueued, sendQueuedNow, useBot } from '../bot'
import { t } from '../../platform/i18n'
import { textOf } from './AgentMessages'
import { IconArrowUp, IconChevron, IconTrash } from '../../ui/icons'
import { IconReply } from './directorIcons'

export function QueueBar() {
  const queued = useBot((s) => s.messages).filter((m) => m.status === 'queued')
  const held = useBot((s) => s.held)
  const [folded, setFolded] = useState(false)
  if (!queued.length) return null
  return (
    <div className="cr-queue">
      <button className="cr-queue-head" onClick={() => setFolded(!folded)}>
        <span>{t('director.queued', queued.length)}</span>
        <span className={`cr-queue-fold${folded ? ' is-folded' : ''}`}><IconChevron /></span>
      </button>
      {!folded && queued.some((m) => held.includes(m.id)) && <small className="cr-queue-held">{t('bot.queueHeld')}</small>}
      {!folded && queued.map((m) => (
        <div key={m.id} className="cr-queue-row">
          <IconReply /><span className="cr-queue-text">{textOf(m) || t('director.queuedMedia')}</span>
          <button title={t('director.sendNow')} onClick={() => void sendQueuedNow(m.id)}><IconArrowUp size={12} /></button>
          <button title={t('home.delete')} onClick={() => void dropQueued(m.id)}><IconTrash size={12} /></button>
        </div>
      ))}
    </div>
  )
}
