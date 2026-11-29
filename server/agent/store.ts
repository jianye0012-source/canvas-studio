import type { Db } from '../db'
import { newId } from '../db'
import { parseJson } from '../http'

export interface Chat {
  id: string
  user: string
  project: string
  title: string
  provider: string
  resume_token: string | null
  run_mode: 'auto' | 'ask'
  pinned: boolean
  archived: boolean
  created_at: number
  updated_at: number
}

export interface Message {
  id: string
  chat_id: string
  role: 'user' | 'assistant'
  blocks: Record<string, any>[]
  status: string
  created_at: number
  usage?: Record<string, unknown> | null
}

const now = () => Date.now() / 1000

const chatOf = (r: any): Chat => ({
  id: r.id, user: 'default', project: r.project, title: r.title, provider: r.provider, resume_token: r.resume_token ?? null,
  run_mode: r.run_mode === 'ask' ? 'ask' : 'auto', pinned: !!r.pinned, archived: !!r.archived, created_at: r.created_at, updated_at: r.updated_at,
})

const messageOf = (r: any): Message => ({
  id: r.id, chat_id: r.chat_id, role: r.role, blocks: parseJson(r.blocks, []), status: r.status, created_at: r.created_at, usage: parseJson(r.usage, null),
})

/** Agent chats and their messages. */
export class ChatStore {
  constructor(private db: Db) {}

  list(project: string, archived = false): Chat[] {
    const rows = this.db.prepare(`SELECT * FROM chats WHERE ${project ? 'project = ? AND ' : ''}archived = ? ORDER BY pinned DESC, updated_at DESC`)
      .all(...(project ? [project, archived ? 1 : 0] : [archived ? 1 : 0])) as any[]
    return rows.map(chatOf)
  }

  get(id: string): Chat | null {
    const r = this.db.prepare('SELECT * FROM chats WHERE id = ?').get(id)
    return r ? chatOf(r) : null
  }

  create(fields: { project: string; provider: string; title?: string; run_mode?: string }): Chat {
    const id = newId(8)
    const t = now()
    this.db.prepare('INSERT INTO chats (id, project, title, provider, run_mode, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, fields.project, fields.title ?? '', fields.provider, fields.run_mode === 'ask' ? 'ask' : 'auto', t, t)
    return this.get(id)!
  }

  update(id: string, patch: Partial<Pick<Chat, 'title' | 'run_mode' | 'pinned' | 'archived' | 'resume_token' | 'provider'>>): Chat | null {
    const sets: string[] = []
    const vals: (string | number | null)[] = []
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined) continue
      sets.push(`${k} = ?`)
      vals.push(typeof v === 'boolean' ? (v ? 1 : 0) : (v as string | number | null))
    }
    sets.push('updated_at = ?')
    vals.push(now())
    this.db.prepare(`UPDATE chats SET ${sets.join(', ')} WHERE id = ?`).run(...vals, id)
    return this.get(id)
  }

  touch(id: string) {
    this.db.prepare('UPDATE chats SET updated_at = ? WHERE id = ?').run(now(), id)
  }

  delete(id: string) {
    this.db.prepare('DELETE FROM messages WHERE chat_id = ?').run(id)
    this.db.prepare('DELETE FROM chats WHERE id = ?').run(id)
  }

  messages(chatId: string): Message[] {
    return (this.db.prepare('SELECT * FROM messages WHERE chat_id = ? ORDER BY seq').all(chatId) as any[]).map(messageOf)
  }

  message(chatId: string, id: string): Message | null {
    const r = this.db.prepare('SELECT * FROM messages WHERE chat_id = ? AND id = ?').get(chatId, id)
    return r ? messageOf(r) : null
  }

  addMessage(m: { chat_id: string; role: 'user' | 'assistant'; blocks: Record<string, any>[]; status?: string }): Message {
    const id = newId(8)
    this.db.prepare('INSERT INTO messages (id, chat_id, role, blocks, status, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, m.chat_id, m.role, JSON.stringify(m.blocks), m.status ?? 'done', now())
    this.touch(m.chat_id)
    return this.message(m.chat_id, id)!
  }

  updateMessage(chatId: string, id: string, patch: { blocks?: Record<string, any>[]; status?: string; usage?: unknown }): Message | null {
    if (patch.blocks) this.db.prepare('UPDATE messages SET blocks = ? WHERE chat_id = ? AND id = ?').run(JSON.stringify(patch.blocks), chatId, id)
    if (patch.status) this.db.prepare('UPDATE messages SET status = ? WHERE chat_id = ? AND id = ?').run(patch.status, chatId, id)
    if (patch.usage !== undefined) this.db.prepare('UPDATE messages SET usage = ? WHERE chat_id = ? AND id = ?').run(JSON.stringify(patch.usage), chatId, id)
    return this.message(chatId, id)
  }

  deleteMessages(chatId: string, ids: string[]) {
    for (const id of ids) this.db.prepare('DELETE FROM messages WHERE chat_id = ? AND id = ?').run(chatId, id)
  }

  /** A copy of the chat up to and including a message. */
  branch(chatId: string, messageId: string): Chat | null {
    const chat = this.get(chatId)
    if (!chat) return null
    const all = this.messages(chatId)
    const at = all.findIndex((m) => m.id === messageId)
    if (at < 0) return null
    const copy = this.create({ project: chat.project, provider: chat.provider, title: `${chat.title || '对话'} · 分支`, run_mode: chat.run_mode })
    for (const m of all.slice(0, at + 1)) this.addMessage({ chat_id: copy.id, role: m.role, blocks: m.blocks, status: m.status === 'queued' ? 'done' : m.status })
    return copy
  }
}
