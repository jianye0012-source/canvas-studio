import { useEffect, useState } from 'react'

import { compactChat, errorText, useBot, type BotMessage } from '../bot'
import { t } from '../../platform/i18n'
import { attempt } from '../../ui/Toast'
import '../../styles/agent.css'

const AUTO_COMPACT = 0.9
const RING = 2 * Math.PI * 5.25

const isCompact = (m: BotMessage) => m.blocks[0]?.type === 'compact'

function usedRatio(messages: BotMessage[], size: number): number | null {
  for (const m of [...messages].reverse()) {
    if (isCompact(m) && m.blocks[0].status === 'done') return 0
    const used = m.usage?.context_tokens
    if (m.role === 'assistant' && used) return Math.min(1, used / size)
  }
  return null
}

export function ContextMeter() {
  const { messages, chats, chatId, providers } = useBot()
  const chat = chats.find((c) => c.id === chatId)
  const size = providers.find((p) => p.id === chat?.provider)?.context_window ?? 0
  const ratio = chat && size ? usedRatio(messages, size) : null
  const last = messages.at(-1)
  const auto = !!chat && !chat.busy && ratio !== null && ratio >= AUTO_COMPACT && !!last && !isCompact(last)
  useEffect(() => { if (auto) compactChat(chat!.id).catch(() => {}) }, [auto, chat])
  if (ratio === null) return null
  const remaining = Math.round((1 - ratio) * 100)
  const label = t('agent.context.remaining', remaining)
  return (
    <button className="cr-agent-context" title={`${label} · ${t('agent.context.compress')}`} aria-label={label} disabled={chat!.busy || !messages.length}
      onClick={() => attempt(compactChat(chat!.id))}>
      <svg width={12} height={12} viewBox="0 0 12 12" fill="none" aria-hidden>
        <circle cx={6} cy={6} r={5.25} stroke="currentColor" strokeWidth={1.5} opacity={0.25} />
        <circle cx={6} cy={6} r={5.25} stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeDasharray={RING} strokeDashoffset={RING * (1 - ratio)} transform="rotate(-90 6 6)" />
      </svg>
    </button>
  )
}

export function CompactNote({ m }: { m: BotMessage }) {
  const [open, setOpen] = useState(false)
  const b = m.blocks[0]
  if (b.status === 'running') return <div className="cr-compact"><span className="cr-spinner cr-spinner-xs" /><span>{t('agent.context.compressing')}</span></div>
  if (b.status === 'error') return <div className="cr-compact is-error"><span>{t('agent.context.failed')}</span><small>{errorText(b.code, b.params, b.text ?? '')}</small></div>
  return (
    <div className="cr-compact">
      <button onClick={() => setOpen(!open)}><span>{t('agent.context.compressed')}</span></button>
      {open && <p>{b.text}</p>}
    </div>
  )
}
