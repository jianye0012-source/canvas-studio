import { useRef, useState } from 'react'

import { voteMessage, type BotMessage } from '../bot'
import { t } from '../../platform/i18n'
import { Popover } from '../../ui/Popover'
import { IconThumbDown, IconThumbUp } from './directorIcons'
import '../../styles/agent-cards.css'

const REASONS = ['request', 'result', 'canvas', 'slow', 'other'] as const

export function Feedback({ m }: { m: BotMessage }) {
  const vote = m.blocks.find((b) => b.type === 'vote')
  const value = vote?.value ?? 0
  const down = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [reasons, setReasons] = useState<string[]>(vote?.reasons ?? [])
  const [note, setNote] = useState(vote?.text ?? '')
  const toggle = (r: string) => setReasons(reasons.includes(r) ? reasons.filter((x) => x !== r) : [...reasons, r])
  const submit = () => { setOpen(false); void voteMessage(m, -1, reasons, note.trim()) }
  return (
    <>
      <button title={t('director.like')} className={value === 1 ? 'is-active' : ''} onClick={() => void voteMessage(m, value === 1 ? 0 : 1)}><IconThumbUp /></button>
      <button ref={down} title={t('director.dislike')} className={value === -1 ? 'is-active' : ''} onClick={() => setOpen(!open)}><IconThumbDown /></button>
      <Popover anchor={down.current} open={open} onClose={() => setOpen(false)} className="cr-settings cr-feedback">
        <h4>{t('agent.feedback.title')}</h4>
        <div className="cr-opt-row">
          {REASONS.map((r) => (
            <button key={r} className={reasons.includes(r) ? 'is-active' : ''} aria-pressed={reasons.includes(r)} onClick={() => toggle(r)}>{t(`agent.feedback.reason.${r}`)}</button>
          ))}
        </div>
        <textarea value={note} rows={3} maxLength={500} placeholder={t('agent.feedback.note')} onChange={(e) => setNote(e.target.value)} />
        <footer>
          <small>{t('agent.feedback.local')}</small>
          <span className="cr-gen-fill" />
          {value === -1 && <button className="cr-feedback-clear" onClick={() => { setOpen(false); setReasons([]); setNote(''); void voteMessage(m, 0) }}>{t('agent.feedback.clear')}</button>}
          <button className="cr-nt-apply" onClick={submit}>{t('agent.feedback.send')}</button>
        </footer>
      </Popover>
    </>
  )
}
