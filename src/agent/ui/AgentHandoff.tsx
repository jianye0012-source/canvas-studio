import { useState } from 'react'

import { currentChat, openChat, saveBlocks, sendMessage, toolName, useBot, type BotBlock, type BotMessage } from '../bot'
import { buildRequest, useAgentMode, type Mode } from '../modes'
import { t } from '../../platform/i18n'
import { IconArrowRight } from './directorIcons'
import '../../styles/agent.css'

const MODES: Mode[] = ['omni', 'original', 'adapt', 'directing']

function pending(m: BotMessage | undefined): BotBlock | null {
  if (!m || m.role !== 'assistant' || m.status === 'streaming' || m.blocks.some((b) => b.type === 'handoff')) return null
  const ok = new Set(m.blocks.filter((b) => b.type === 'tool_result' && b.status !== 'error').map((b) => b.id))
  return m.blocks.filter((b) => b.type === 'tool_use' && toolName(b.name) === 'handoff' && ok.has(b.id) && MODES.includes(b.input?.mode)).at(-1) ?? null
}

export function HandoffCard() {
  const m = useBot((s) => s.messages.at(-1))
  const [busy, setBusy] = useState(false)
  const use = pending(m)
  if (!m || !use) return null
  const mode = use.input!.mode as Mode
  const name = t(`director.mode.${mode}`)
  const stay = () => void saveBlocks(m, [...m.blocks, { type: 'handoff' }])
  const go = async () => {
    setBusy(true)
    const source = currentChat()
    useAgentMode.setState({ mode })
    await openChat(null)
    try {
      await sendMessage(String(use.input!.request), [], buildRequest([]).context, null, '', source && { chat_id: source.id, title: source.title })
      await saveBlocks(m, [...m.blocks, { type: 'handoff', mode, chat_id: useBot.getState().chatId ?? '' }])
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="cr-handoff" aria-live="polite">
      <b>{t('agent.handoff.title', name)}</b>
      <p>{use.input?.reason || t(`agent.handoff.desc.${mode}`)}</p>
      <div>
        <button disabled={busy} onClick={stay}>{t('agent.handoff.stay')}</button>
        <button className="is-primary" disabled={busy} onClick={() => void go()}>{t('agent.handoff.go', name)}</button>
      </div>
    </section>
  )
}

export function HandoffNotice({ b }: { b: BotBlock }) {
  if (!b.chat_id) return null
  return (
    <button className="cr-handoff-notice" onClick={() => void openChat(b.chat_id!)}>
      <span>{t('agent.handoff.switched', t(`director.mode.${b.mode}`))}</span><IconArrowRight />
    </button>
  )
}

export function SourceChip({ b }: { b: BotBlock }) {
  return (
    <button className="cr-source-chip" onClick={() => void openChat(b.chat_id!)}>
      {t('agent.handoff.from', b.title || t('agent.handoff.fallback'))}
    </button>
  )
}
