import { useEffect, useMemo, useRef, useState } from 'react'

import { currentChat, sendMessage, useBot, type BotMessage, type Ref } from '../agent/bot'
import { stepLabel } from '../agent/ui/AgentCards'
import { Assistant, textOf, User } from '../agent/ui/AgentMessages'
import { t } from '../platform/i18n'
import { fill } from '../platform/prompt'
import { IconArrowUp, IconCheck, IconChevron, IconChevronRight, IconClose, IconPlus, IconStop } from '../ui/icons'
import { pickFiles } from '../ui/files'
import { attempt } from '../ui/Toast'
import { coverShot, saveCover } from './canvas'
import stage from './prompts/stage.md?raw'
import { useDirector } from './store'

export const stageContext = (nodeId: string) => fill(stage, { node: nodeId })

const DONE_MS = 5000

interface Session { chatId: string; from: number }
const sessions = new Map<string, Session>()

function progress(messages: BotMessage[]): string {
  const m = messages.at(-1)
  if (m?.role !== 'assistant') return t('d3t.generating')
  const done = new Set(m.blocks.filter((b) => b.type === 'tool_result').map((b) => b.id))
  const step = [...m.blocks].reverse().find((b) => b.type === 'tool_use' && !done.has(b.id))
  return step ? stepLabel(step, 'run') : textOf(m) || t('d3t.generating')
}

function History({ messages, onClose }: { messages: BotMessage[]; onClose: () => void }) {
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }) }, [messages])
  return (
    <section className="d3t-history" aria-label={t('d3t.history')}>
      <button className="d3t-history-head" onClick={onClose}><span>{t('d3t.history')}</span><IconChevron size={14} /></button>
      <div ref={list} className="d3t-history-list">
        {messages.filter((m) => m.blocks[0]?.type !== 'compact').map((m) => (m.role === 'user' ? <User key={m.id} m={m} /> : <Assistant key={m.id} m={m} />))}
      </div>
    </section>
  )
}

export function AgentComposer({ expanded, onExpand }: { expanded: boolean; onExpand: () => void }) {
  const nodeId = useDirector((s) => s.nodeId)
  const busy = useBot(() => !!currentChat()?.busy)
  const [session, setSession] = useState(() => (nodeId ? sessions.get(nodeId) : undefined))
  const all = useBot((s) => s.messages)
  const messages = useMemo(() => (session ? all.filter((m) => m.chat_id === session.chatId && m.created_at >= session.from && m.status !== 'queued') : []), [all, session])
  const running = useBot((s) => !!session && !!s.chats.find((c) => c.id === session.chatId)?.busy)
  const [text, setText] = useState('')
  const [refs, setRefs] = useState<Ref[]>([])
  const [sending, setSending] = useState(false)
  const [history, setHistory] = useState(false)
  const [done, setDone] = useState(false)
  const working = useRef(false)
  const ran = useRef(false)
  useEffect(() => {
    const ended = working.current && !busy
    working.current = busy
    const { engine, composition: c, nodeId: id, activeCamera } = useDirector.getState()
    if (!ended || !engine || !c?.cameras.length || !id) return
    const shot = coverShot(engine, id, c, (c.cameras.find((e) => e.id === activeCamera) ?? c.cameras[0]).id)
    if (shot) attempt(shot.then((blob) => saveCover(id, c, blob)))
  }, [busy])
  useEffect(() => {
    const ended = ran.current && !running
    ran.current = running
    if (!ended) return
    setDone(true)
    const timer = setTimeout(() => setDone(false), DONE_MS)
    return () => clearTimeout(timer)
  }, [running])
  useEffect(() => { if (!expanded) setHistory(false) }, [expanded])

  const attach = async () => {
    const picked = await pickFiles('image/*', false)
    setRefs(picked.map((p) => ({ id: '', src: p.url, name: p.name, kind: 'image' })))
  }
  const send = async () => {
    if (!nodeId || !text.trim() || sending || running) return
    setSending(true)
    try {
      const sent = await sendMessage(text.trim(), refs, stageContext(nodeId))
      if (session?.chatId !== sent.chat_id) {
        const next = { chatId: sent.chat_id, from: sent.created_at }
        sessions.set(nodeId, next)
        setSession(next)
      }
      setText('')
      setRefs([])
    } catch (e) {
      useDirector.getState().notify(e instanceof Error ? e.message : String(e))
    } finally {
      setSending(false)
    }
  }
  const showHistory = expanded && history && messages.length > 0
  const strip = expanded && !showHistory && (done || running || messages.length > 0)
  const status = done
    ? <span className="d3t-status is-done" role="status"><IconCheck size={14} />{t('d3t.taskDone')}</span>
    : running ? <span className="d3t-status is-running">{progress(messages)}</span> : <span className="d3t-status">{t('d3t.history')}</span>
  return (
    <div className={`d3t-composer-wrap${expanded ? ' is-open' : ''}`}>
      {showHistory && <History messages={messages} onClose={() => setHistory(false)} />}
      {strip && (
        <button className="d3t-strip" onClick={() => setHistory(messages.length > 0)}>
          {status}<IconChevronRight size={14} />
        </button>
      )}
      <div className="d3t-composer" onFocusCapture={onExpand}>
        {!expanded && (running || done) ? (
          <button className="d3t-composer-busy" onClick={() => { onExpand(); setHistory(true) }}>{status}</button>
        ) : (
          <>
            {refs.map((r) => (
              <span key={r.src} className="d3t-composer-ref">
                <img src={r.src} alt={r.name} />
                <button onClick={() => setRefs([])} aria-label={t('d3t.removeRef')}><IconClose size={10} /></button>
              </span>
            ))}
            {!refs.length && <button className="d3t-composer-add" disabled={running} onClick={() => void attach()} aria-label={t('d3t.addRef')}><IconPlus size={16} /></button>}
            <input value={text} disabled={running} placeholder={t(messages.length ? 'd3t.composerMore' : 'd3t.composerEmpty')} onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) void send() }} />
          </>
        )}
        <button className={`d3t-composer-send${running ? ' is-running' : ''}`} disabled={running || !text.trim() || sending} onClick={() => void send()}
          aria-label={t(running ? 'd3t.generating' : 'd3t.send')} title={t(running ? 'd3t.generating' : 'd3t.send')}>
          {running ? <IconStop size={10} /> : sending ? <span className="cr-spinner cr-spinner-sm" /> : <IconArrowUp size={16} />}
        </button>
      </div>
    </div>
  )
}
