import { useState } from 'react'

import { answerAsk, type BotBlock } from '../bot'
import { t } from '../../platform/i18n'
import '../../styles/agent-cards.css'

export const EPISODE_KIND = 'episode'

export function EpisodeCard({ b, onDismiss }: { b: BotBlock; onDismiss: () => void }) {
  const [notes, setNotes] = useState('')
  const next = (b.episode ?? 0) + 1
  const send = (id: string) => void answerAsk(b.ask_id!, { selected: [id], other_text: id === 'stop' ? '' : notes.trim() }).catch(onDismiss)
  return (
    <div className="cr-pask cr-episode">
      <div className="cr-pask-head">
        <div className="cr-pask-q">{t('agent.episode.title', b.episode ?? 0, b.total ?? 0)}</div>
        <span className="cr-episode-bar"><i style={{ width: `${Math.round(((b.episode ?? 0) / Math.max(1, b.total ?? 1)) * 100)}%` }} /></span>
      </div>
      <b className="cr-episode-name">{b.prompt}</b>
      {b.detail && <p className="cr-pask-detail">{b.detail}</p>}
      <input className="cr-pask-other" value={notes} maxLength={300} placeholder={t('agent.episode.notes', next)} onChange={(e) => setNotes(e.target.value)} />
      <footer>
        <button onClick={() => send('stop')}>{t('agent.episode.stop')}</button>
        <span className="cr-gen-fill" />
        <button onClick={() => send('all')}>{t('agent.episode.all')}</button>
        <button className="is-primary" onClick={() => send('continue')}>{t('agent.episode.next', next)}</button>
      </footer>
    </div>
  )
}

export function EpisodeRecord({ b }: { b: BotBlock }) {
  if (b.status === 'pending') return <div className="cr-pask-row is-live">{t('agent.episode.waiting', b.episode ?? 0)}</div>
  const choice = b.status === 'answered' ? b.selected?.[0] ?? 'stop' : 'stop'
  return <div className="cr-pask-row">{t(`agent.episode.did.${choice}`, b.episode ?? 0)}{b.other_text ? ` · ${b.other_text}` : ''}</div>
}
