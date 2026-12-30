import { useEffect, useRef, useState, type PointerEvent } from 'react'

import { openChat, useBot } from '../bot'
import { notifySupported, setPrefs, usePrefs } from '../prefs'
import { keepSession } from '../session'
import { t } from '../../platform/i18n'
import { loadSubjects } from '../../library/library'
import { useReel } from '../../canvas/store'
import { AskCard, usePendingAsk } from './AgentAsk'
import { FileViewer, PlanBar } from './AgentCards'
import { Composer } from './AgentComposer'
import { CompactNote } from './AgentContext'
import { HandoffCard } from './AgentHandoff'
import { Assistant, User } from './AgentMessages'
import { QueueBar } from './AgentQueue'
import { Results } from './AgentResults'
import { Welcome } from './AgentWelcome'
import { enableNotify } from './AgentSettings'
import { openAgentSettings } from '../../ui/agentSettings'
import { chatLabel, History } from './AgentHistory'
import { IconAgent, IconClose, IconMinus, IconSliders } from '../../ui/icons'
import { IconDock, IconFloat, IconNewChat } from './directorIcons'
import { ScriptSetter } from './ScriptSetter'
import { SkillIntake } from '../../skills/ui/SkillIntake'
import '../../styles/agent.css'

const MIN_W = 340
const MIN_H = 420
const SCROLL_SLACK = 40
const EDGES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']

function NotifyTip() {
  const { notify, notifyTip } = usePrefs()
  if (!notifyTip || notify || !notifySupported() || Notification.permission !== 'default') return null
  return (
    <div className="cr-notify-tip">
      <span>{t('director.notifyTip')}</span>
      <button className="cr-notify-on" onClick={() => void enableNotify(true)}>{t('director.enable')}</button>
      <span className="cr-gen-fill" />
      <button onClick={() => setPrefs({ notifyTip: false })}><IconClose size={14} /></button>
    </div>
  )
}

function useWindowDrag() {
  const start = useRef<{ x: number; y: number; w: number; h: number; r: number; b: number; edge: string } | null>(null)
  const down = (edge: string) => (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || (edge === 'move' && (e.target as HTMLElement).closest('button'))) return
    const { w, h, r, b } = usePrefs.getState()
    start.current = { x: e.clientX, y: e.clientY, w, h, r, b, edge }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e: PointerEvent<HTMLElement>) => {
    const s = start.current
    if (!s) return
    const dx = e.clientX - s.x
    const dy = e.clientY - s.y
    let { w, h, r, b } = s
    if (s.edge === 'move') { r -= dx; b -= dy } else {
      if (s.edge.includes('w')) w -= dx
      if (s.edge.includes('e')) { w += dx; r -= dx }
      if (s.edge.includes('n')) h -= dy
      if (s.edge.includes('s')) { h += dy; b -= dy }
    }
    w = Math.min(Math.max(MIN_W, w), innerWidth - 24)
    h = Math.min(Math.max(MIN_H, h), innerHeight - 24)
    usePrefs.setState({ w, h, r: Math.min(Math.max(0, r), innerWidth - w), b: Math.min(Math.max(0, b), innerHeight - h) })
  }
  const up = () => {
    if (!start.current) return
    start.current = null
    setPrefs({})
  }
  return (edge: string) => ({ onPointerDown: down(edge), onPointerMove: move, onPointerUp: up, onPointerCancel: up })
}

export function AgentPanel() {
  const { open, enabled, messages, chats, chatId } = useBot()
  const { docked, w, h, r, b } = usePrefs()
  const list = useRef<HTMLDivElement>(null)
  const drag = useWindowDrag()
  const chat = chats.find((c) => c.id === chatId)
  const [away, setAway] = useState(false)
  const ask = usePendingAsk()
  const toBottom = () => list.current?.scrollTo({ top: list.current.scrollHeight })
  useEffect(() => setAway(false), [chatId])
  // streaming changes `messages` many times a second: scroll once per frame, and only when the reader is at the bottom
  useEffect(() => {
    if (away) return
    const id = requestAnimationFrame(toBottom)
    return () => cancelAnimationFrame(id)
  }, [messages, away])
  useEffect(() => { if (open) void loadSubjects() }, [open])
  useEffect(() => keepSession(useReel.getState().id), [])
  useEffect(() => {
    const root = document.documentElement.style
    if (open && docked) root.setProperty('--cr-dock', `${w}px`)
    else root.removeProperty('--cr-dock')
  }, [open, docked, w])
  const newChat = () => { void openChat(null); useBot.setState({ newRunMode: usePrefs.getState().runMode }) }
  const width = Math.min(w, innerWidth - 24)
  const style = docked ? { width } : { width, height: Math.min(h, innerHeight - 24), right: r, bottom: b }
  return (
    <>
      {open && (
        <aside className={`cr-agent${docked ? ' is-docked' : ''}`} style={style}>
          <header {...(docked ? {} : drag('move'))}>
            <b>{chat ? chatLabel(chat) : t('bot.newChat')}</b>
            <span className="cr-gen-fill" />
            <button className="cr-agent-icon" title={t('bot.newChat')} disabled={!chatId} onClick={newChat}><IconNewChat /></button>
            <Results />
            <History />
            <button className="cr-agent-icon" title={t('director.settingsTitle')} onClick={openAgentSettings}><IconSliders /></button>
            <button className="cr-agent-icon" title={t(docked ? 'director.float' : 'director.dock')} onClick={() => setPrefs({ docked: !docked })}>{docked ? <IconFloat /> : <IconDock />}</button>
            <button className="cr-agent-icon" title={t('bot.close')} onClick={() => useBot.setState({ open: false })}><IconMinus /></button>
          </header>
          <div ref={list} className="cr-agent-list" onScroll={(e) => { const el = e.currentTarget; setAway(el.scrollHeight - el.scrollTop - el.clientHeight > SCROLL_SLACK) }}>
            {enabled === false && (
              <div className="cr-agent-empty">
                <div className="cr-agent-orb"><IconAgent /></div>
                <p>{t('bot.disabled')}</p>
                <button className="cr-nt-apply" onClick={openAgentSettings}>{t('bot.openSettings')}</button>
              </div>
            )}
            {enabled !== false && messages.length === 0 && <Welcome />}
            {messages.filter((m) => m.status !== 'queued').map((m) => (m.role === 'user'
              ? <User key={m.id} m={m} />
              : m.blocks[0]?.type === 'compact' ? <CompactNote key={m.id} m={m} /> : <Assistant key={m.id} m={m} />))}
            {away && <button className="cr-to-bottom" onClick={toBottom}>{t('director.toBottom')}</button>}
          </div>
          <NotifyTip />
          <PlanBar />
          <QueueBar />
          <SkillIntake />
          <HandoffCard />
          {ask ? <AskCard b={ask} /> : <Composer />}
          {(docked ? ['w'] : EDGES).map((edge) => <div key={edge} className={`cr-agent-edge is-${edge}`} title={t('director.resize')} {...drag(edge)} />)}
        </aside>
      )}
      <ScriptSetter />
      <FileViewer />
    </>
  )
}
