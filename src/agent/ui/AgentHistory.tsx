import { useEffect, useRef, useState } from 'react'

import { deleteChat, openChat, updateChat, useBot, type BotChat } from '../bot'
import { lang, t } from '../../platform/i18n'
import { IconEdit } from '../../ui/assetIcons'
import { ask } from '../../ui/ask'
import { IconHistory, IconTrash } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { toast } from '../../ui/Toast'
import '../../styles/canvas.css'

const TITLE_MAX = 120
const TICK_MS = 30_000

const locale = () => (lang === 'zh' ? 'zh-CN' : 'en-US')

const STAMP: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }

export const chatLabel = (c: BotChat) => c.title || t('parity.chat.unnamed', new Date(c.created_at * 1000).toLocaleString(locale(), STAMP))

function ago(ts: number): string {
  const now = new Date()
  const at = new Date(ts * 1000)
  const secs = Math.floor(Math.max(0, now.getTime() - at.getTime()) / 1000)
  const sameYear = at.getFullYear() === now.getFullYear()
  if (sameYear && at.getMonth() === now.getMonth() && at.getDate() === now.getDate()) {
    if (secs < 60) return lang === 'en' && secs >= 1 ? t('parity.chat.seconds', secs) : t('parity.chat.justNow')
    if (secs < 3600) return t('parity.chat.minutes', Math.floor(secs / 60))
    return at.toLocaleTimeString(locale(), lang === 'en' ? { hour: 'numeric', minute: '2-digit' } : { hour: '2-digit', minute: '2-digit', hour12: false })
  }
  const short = lang === 'en' ? 'short' : 'numeric'
  return at.toLocaleDateString(locale(), sameYear ? { month: short, day: 'numeric' } : { year: 'numeric', month: short, day: 'numeric' })
}

function Rename({ chat, onDone }: { chat: BotChat; onDone: () => void }) {
  const done = useRef(false)
  const commit = async (value: string) => {
    if (done.current) return
    done.current = true
    onDone()
    const title = value.trim()
    if (!title || title === chat.title) return
    try {
      await updateChat(chat.id, { title })
      toast(t('parity.chat.renamed'))
    } catch (e) {
      toast(e instanceof Error ? e.message : t('parity.chat.renameFailed'), true)
    }
  }
  return (
    <input
      className="cr-chat-rename"
      autoFocus
      maxLength={TITLE_MAX}
      defaultValue={chat.title}
      onFocus={(e) => e.currentTarget.select()}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter') { e.preventDefault(); void commit(e.currentTarget.value) }
        else if (e.key === 'Escape') { e.preventDefault(); done.current = true; onDone() }
      }}
      onBlur={(e) => void commit(e.currentTarget.value)}
    />
  )
}

async function remove(chat: BotChat) {
  const name = chatLabel(chat)
  if (!(await ask({ title: t('parity.chat.delete'), message: t('parity.chat.deleteConfirm', name), confirm: t('parity.chat.delete'), danger: true }))) return
  try {
    await deleteChat(chat.id)
    toast(t('parity.chat.deleted'))
  } catch (e) {
    toast(e instanceof Error ? e.message : t('parity.chat.deleteFailed'), true)
  }
}

export function History() {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [renaming, setRenaming] = useState<string | null>(null)
  const [, tick] = useState(0)
  const { chats, chatId } = useBot()
  useEffect(() => {
    if (!open) { setRenaming(null); setQuery(''); return }
    const timer = setInterval(() => tick((n) => n + 1), TICK_MS)
    return () => clearInterval(timer)
  }, [open])
  const q = query.trim().toLowerCase()
  const shown = q ? chats.filter((c) => chatLabel(c).toLowerCase().includes(q)) : chats
  return (
    <>
      <button ref={ref} className="cr-agent-icon" title={t('parity.chat.history')} onClick={() => setOpen(!open)}><IconHistory size={16} /></button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} placement="bottom" className="cr-zoom-menu cr-canvas-menu cr-chat-menu">
        <h4 className="cr-chat-title">{t('parity.chat.history')}</h4>
        {chats.length > 0 && (
          <input
            className="cr-side-search"
            value={query}
            placeholder={t('parity.chat.search')}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key !== 'Escape' || query) { e.stopPropagation(); if (e.key === 'Escape') setQuery('') } }}
          />
        )}
        {chats.length === 0 && <div className="cr-side-empty">{t('parity.chat.none')}</div>}
        {chats.length > 0 && shown.length === 0 && <div className="cr-side-empty">{t('parity.chat.noMatch')}</div>}
        {shown.map((c) => (
          <div key={c.id} className={`cr-chat-row${c.id === chatId ? ' is-active' : ''}`}>
            {renaming === c.id ? <Rename chat={c} onDone={() => setRenaming(null)} /> : (
              <>
                <button onClick={() => { if (c.id !== chatId) void openChat(c.id); setOpen(false) }}>
                  <span>{chatLabel(c)}</span>
                  {c.busy && <span className="cr-spinner cr-spinner-sm" />}
                </button>
                <small className="cr-chat-date" title={new Date(c.updated_at * 1000).toLocaleString(locale())}>{ago(c.updated_at)}</small>
                <span className="cr-chat-acts">
                  <button title={t('parity.chat.rename')} onClick={() => setRenaming(c.id)}><IconEdit size={14} /></button>
                  <button title={t('parity.chat.delete')} onClick={() => void remove(c)}><IconTrash size={14} /></button>
                </span>
              </>
            )}
          </div>
        ))}
      </Popover>
    </>
  )
}
