import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { Hono } from 'hono'

import type { Ctx } from '../context'
import { kvGet, kvSet, nowMs } from '../db'
import { HttpError, badRequest, errorText, jsonBody, notFound, parseJson } from '../http'
import { workspacePath } from '../files'
import type { ChannelStore } from '../channels/store'
import { PROTOCOLS } from '../channels/store'
import type { ContentPart } from '../channels/protocol'
import type { CommandRelay } from './relay'
import { parseAnswer } from './asks'
import { PROVIDER_ID, type TurnRunner } from './turns'
import type { ChatStore } from './store'

/** App settings the canvas reads at /comfyreel/settings; the agent is the built-in one on the channels' chat models. */
export const SETTINGS_SPEC: Record<string, unknown> = {
  'enable-mcp': true,
  'enable-bot': true,
  'bot-provider': PROVIDER_ID,
  [`bot-model-${PROVIDER_ID}`]: '',
  'bot-web-search': false,
  'bot-external-runs': true,
  'generation-target': 'local',
}

export const getSettings = (ctx: Ctx): Record<string, unknown> => {
  const saved = kvGet<Record<string, unknown>>(ctx.db, 'settings', {})
  return Object.fromEntries(Object.entries(SETTINGS_SPEC).map(([k, d]) => [k, saved[k] ?? d]))
}

const SKILL_ID = /^[\w-]{1,64}$/
const PRIMARY = 'SKILL.md'

export function parseSkill(text: string): [Record<string, string>, string] {
  const meta: Record<string, string> = {}
  let body = text
  if (text.startsWith('---')) {
    const end = text.indexOf('\n---', 3)
    if (end > 0) {
      for (const line of text.slice(3, end).split('\n')) {
        const i = line.indexOf(':')
        if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim()
      }
      body = text.slice(text.indexOf('\n', end + 1) + 1)
    }
  }
  return [meta, body.trim()]
}

export function agentRoutes(app: Hono, ctx: Ctx, deps: { chats: ChatStore; runner: TurnRunner; relay: CommandRelay; channels: ChannelStore }) {
  const { chats, runner, relay, channels } = deps
  const enabled = () => !!getSettings(ctx)['enable-bot']
  const off = () => new HttpError(403, 'Agent 已关闭：请在“设置 → Agent”里打开')

  app.get('/comfyreel/settings', (c) => c.json(getSettings(ctx)))
  app.put('/comfyreel/settings', async (c) => {
    const body = await jsonBody(c)
    const current = getSettings(ctx)
    for (const [k, v] of Object.entries(body)) {
      if (!(k in SETTINGS_SPEC)) throw badRequest(`unknown setting ${k}`)
      if (typeof v !== typeof SETTINGS_SPEC[k]) throw badRequest(`${k} must be a ${typeof SETTINGS_SPEC[k]}`)
      current[k] = v
    }
    kvSet(ctx.db, 'settings', current)
    return c.json(current)
  })

  // skills: the bundled ones ship as files; the user's own live in the database
  const builtin = () => {
    const dir = ctx.paths.skills
    return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.md')) : []
  }
  const userSkill = (id: string) => ctx.db.prepare('SELECT * FROM skills WHERE id = ?').get(id) as any
  const readSkill = (ref: string) => {
    const [source, id] = ref.split(':')
    if (!SKILL_ID.test(id ?? '') || !['builtin', 'user'].includes(source)) throw badRequest(`bad skill id ${ref}`)
    let meta: Record<string, string>
    let body: string
    if (source === 'builtin') {
      const file = join(ctx.paths.skills, `${id}.md`)
      if (!existsSync(file)) throw badRequest(`skill ${ref} not found`)
      ;[meta, body] = parseSkill(readFileSync(file, 'utf8'))
    } else {
      const row = userSkill(id)
      if (!row) throw badRequest(`skill ${ref} not found`)
      const files = parseJson<Record<string, string>>(row.files, {})
      ;[meta, body] = parseSkill(files[PRIMARY] ?? '')
      if (row.folder) {
        const extra = Object.keys(files).filter((p) => p !== PRIMARY && p.endsWith('.md')).sort()
        body = [body, ...extra.map((p) => `--- File: ${p} ---\n${files[p].trim()}`)].filter(Boolean).join('\n\n')
      }
    }
    if (!body) throw badRequest(`skill ${ref} is empty`)
    return { id: ref, name: meta.name || id, body }
  }
  app.get('/comfyreel/skills', (c) => c.json({
    skills: (ctx.db.prepare('SELECT * FROM skills ORDER BY created').all() as any[]).map((r) => ({ id: r.id, folder: !!r.folder, files: parseJson(r.files, {}), enabled: r.enabled !== 0 })),
    builtin: builtin().map((f) => f.replace(/\.md$/, '')),
  }))
  app.put('/comfyreel/skills/:sid', async (c) => {
    const sid = c.req.param('sid')
    if (!SKILL_ID.test(sid)) throw badRequest('bad skill id')
    const body = await jsonBody(c)
    const files = body.files
    const ok = files && typeof files === 'object' && typeof files[PRIMARY] === 'string'
      && Object.entries(files).every(([p, t]) => typeof t === 'string' && p && !p.startsWith('/') && !p.split('/').includes('..'))
    if (!ok) throw badRequest(`files must map relative paths to text and include ${PRIMARY}`)
    const folder = body.folder === true
    if (!folder && Object.keys(files).length > 1) throw badRequest(`a single-file skill has only ${PRIMARY}`)
    const now = nowMs()
    ctx.db.prepare('INSERT INTO skills (id, folder, files, enabled, created, updated) VALUES (?, ?, ?, 1, ?, ?) ON CONFLICT(id) DO UPDATE SET folder = excluded.folder, files = excluded.files, updated = excluded.updated')
      .run(sid, folder ? 1 : 0, JSON.stringify(files), now, now)
    const row = userSkill(sid)
    return c.json({ id: row.id, folder: !!row.folder, files: parseJson(row.files, {}) })
  })
  app.delete('/comfyreel/skills/:sid', (c) => {
    ctx.db.prepare('DELETE FROM skills WHERE id = ?').run(c.req.param('sid'))
    return c.json({ ok: true })
  })

  // the agent
  const textModels = () => channels.catalog('text')
  app.get('/comfyreel/bot/status', (c) => {
    if (!enabled()) return c.json({ enabled: false, user: 'default', providers: [] })
    const models = textModels()
    const model = runner.modelRef()
    const available = models.length > 0
    return c.json({
      enabled: true, user: 'default',
      providers: [{
        id: PROVIDER_ID, label: '内置 Agent', available, version: model ? model.split('::')[1] : '', logged_in: true,
        detail: available ? '' : '还没有文字模型：请先在“模型渠道”里添加渠道并启用对话模型',
        stateful: false, attachments: models.some((m) => m.kinds.includes('vision')), context_window: 0, branch: true,
        models: models.map((m) => m.ref),
        model_options: models.map((m) => ({ value: m.ref, label: m.label, group: m.channelName })),
      }],
    })
  })

  const owned = (id: string) => {
    if (!enabled()) throw off()
    const chat = chats.get(id)
    if (!chat) throw notFound('chat not found')
    return chat
  }

  app.get('/comfyreel/bot/chats', (c) => {
    if (!enabled()) throw off()
    const list = chats.list(c.req.query('project') ?? '', c.req.query('archived') === '1').map((ch) => ({ ...ch, busy: runner.active.has(ch.id) }))
    return c.json({ chats: list })
  })
  app.post('/comfyreel/bot/chats', async (c) => {
    if (!enabled()) throw off()
    const body = await jsonBody(c)
    if (!body.project) throw badRequest('project required')
    const chat = chats.create({ project: String(body.project), provider: PROVIDER_ID, title: String(body.title ?? ''), run_mode: body.run_mode })
    runner.broadcast('chat_created', { chat })
    return c.json({ chat })
  })
  app.get('/comfyreel/bot/chats/:cid', (c) => {
    const chat = owned(c.req.param('cid'))
    const state = runner.active.get(chat.id)
    const messages = chats.messages(chat.id).map((m) => (state && m.id === state.messageId ? { ...m, blocks: state.blocks } : m))
    return c.json({ chat: { ...chat, busy: !!state }, messages })
  })
  app.patch('/comfyreel/bot/chats/:cid', async (c) => {
    const chat = owned(c.req.param('cid'))
    const body = await jsonBody(c)
    if (body.run_mode !== undefined && !['auto', 'ask'].includes(body.run_mode)) throw badRequest("run_mode must be 'auto' or 'ask'")
    const updated = chats.update(chat.id, {
      title: body.title !== undefined ? String(body.title) : undefined, run_mode: body.run_mode,
      pinned: 'pinned' in body ? !!body.pinned : undefined, archived: 'archived' in body ? !!body.archived : undefined,
    })
    runner.broadcast('chat_updated', { chat: updated })
    return c.json({ chat: updated })
  })
  app.delete('/comfyreel/bot/chats/:cid', async (c) => {
    const chat = owned(c.req.param('cid'))
    runner.queued.delete(chat.id)
    await runner.stop(chat.id)
    chats.delete(chat.id)
    runner.broadcast('chat_deleted', { chat_id: chat.id })
    return c.json({ ok: true })
  })

  app.post('/comfyreel/bot/chats/:cid/send', async (c) => {
    const chat = owned(c.req.param('cid'))
    const body = await jsonBody(c)
    const text = String(body.text ?? '').trim()
    const refs = Array.isArray(body.refs) ? body.refs.filter((r: any) => r && typeof r.src === 'string').map((r: any) => ({ id: String(r.id ?? ''), src: r.src, name: String(r.name ?? ''), kind: ['image', 'video', 'audio', 'pdf'].includes(r.kind) ? r.kind : 'image' })) : []
    if (!text && !refs.length) throw badRequest('text or refs required')
    const attachments: { data: string; mime: string }[] = []
    const lines: string[] = []
    for (const [i, r] of refs.entries()) {
      if ((r.kind === 'image' || r.kind === 'video') && attachments.length < 12) {
        try { attachments.push(await runner.attachment(r.src)) } catch (e) { throw badRequest(`could not read ${r.src} (${errorText(e)})`) }
      }
      const label = r.name ? ` "${r.name}"` : ''
      const target = r.id ? `node id ${r.id}` : 'not on the canvas'
      const use = r.id ? 'Use the node id as an input or with apply_tool.' : `To use it, place it with add_node kind ${r.kind} and url.`
      lines.push(`[Attached ${r.kind} ${i + 1}${label}: ${target} — ${r.src}. ${use}]`)
    }
    const display: Record<string, any>[] = refs.map((r: any) => ({ type: r.kind, url: r.src, node: r.id, name: r.name }))
    if (body.skill) {
      const skill = readSkill(String(body.skill))
      display.unshift({ type: 'skill', id: skill.id, name: skill.name })
      lines.unshift(`[Skill "${skill.name}": follow this playbook for the request above]\n${skill.body}\n[End of skill]`)
    }
    if (body.source?.chat_id) display.unshift({ type: 'source', chat_id: String(body.source.chat_id), title: String(body.source.title ?? '') })
    if (body.setter) display.push({ type: 'setter', text: String(body.setter) })
    if (text) display.push({ type: 'text', text })
    const context = String(body.context ?? '').trim()
    const client = String(body.client_id ?? '')
    relay.noteClient(client, chat.project)
    const providerText = [text || 'Look at the attached images and tell me what you see.', [...lines, ...(context ? [context] : [])].join('\n')].filter(Boolean).join('\n\n')
    if (runner.active.has(chat.id)) {
      const userMsg = chats.addMessage({ chat_id: chat.id, role: 'user', blocks: display, status: 'queued' })
      runner.enqueue(chat, { text, providerText, attachments, userMsg, client })
      return c.json({ queued: true, user_message: userMsg })
    }
    const userMsg = chats.addMessage({ chat_id: chat.id, role: 'user', blocks: display })
    const assistant = runner.begin(chat, { text, providerText, attachments, userMsg, client })
    return c.json({ user_message: userMsg, assistant_message: assistant })
  })

  app.post('/comfyreel/bot/chats/:cid/log', async (c) => {
    const chat = owned(c.req.param('cid'))
    const body = await jsonBody(c)
    if (!Array.isArray(body.blocks)) throw badRequest('blocks must be a list')
    const text = String(body.text ?? '').trim()
    const user = chats.addMessage({ chat_id: chat.id, role: 'user', blocks: [{ type: 'text', text }] })
    const assistant = chats.addMessage({ chat_id: chat.id, role: 'assistant', blocks: body.blocks })
    if (!chat.title) runner.broadcast('chat_updated', { chat: chats.update(chat.id, { title: text.replace(/\s+/g, ' ').slice(0, 48) }) })
    runner.broadcast('messages_logged', { chat_id: chat.id, messages: [user, assistant] })
    return c.json({ messages: [user, assistant] })
  })

  app.patch('/comfyreel/bot/chats/:cid/messages/:mid', async (c) => {
    const chat = owned(c.req.param('cid'))
    const body = await jsonBody(c)
    if (!Array.isArray(body.blocks)) throw badRequest('blocks must be a list')
    if (runner.active.get(chat.id)?.messageId === c.req.param('mid')) throw new HttpError(409, 'message is streaming')
    const message = chats.updateMessage(chat.id, c.req.param('mid'), { blocks: body.blocks })
    if (!message) throw notFound('message not found')
    return c.json({ message })
  })

  app.post('/comfyreel/bot/chats/:cid/stop', async (c) => {
    const chat = owned(c.req.param('cid'))
    if (!runner.active.has(chat.id)) throw new HttpError(409, 'no active turn')
    await runner.stop(chat.id)
    return c.json({ ok: true })
  })
  app.delete('/comfyreel/bot/chats/:cid/queue/:mid', (c) => {
    const chat = owned(c.req.param('cid'))
    runner.dropQueued(chat.id, [c.req.param('mid')])
    return c.json({ ok: true })
  })
  app.post('/comfyreel/bot/chats/:cid/queue/:mid/send', async (c) => {
    const chat = owned(c.req.param('cid'))
    await runner.sendQueuedNow(chat.id, c.req.param('mid'))
    return c.json({ ok: true })
  })

  app.post('/comfyreel/bot/chats/:cid/compact', async (c) => {
    const chat = owned(c.req.param('cid'))
    if (runner.active.has(chat.id)) throw new HttpError(409, 'the agent is busy; compress after this turn')
    const messages = chats.messages(chat.id)
    if (!messages.length) throw new HttpError(409, 'nothing to compress yet')
    const transcript = messages.map((m) => `${m.role}: ${m.blocks.filter((b) => b.type === 'text').map((b) => b.text).join('\n')}`).join('\n\n').slice(-60_000)
    const message = chats.addMessage({ chat_id: chat.id, role: 'assistant', blocks: [], status: 'streaming' })
    runner.broadcast('compact_start', { chat_id: chat.id, message })
    void (async () => {
      let status = 'done'
      let blocks: Record<string, any>[] = []
      try {
        const summary = await complete(channels, `Summarize this conversation so it can continue from the summary alone: the goal, decisions, node ids and names, open tasks. Write in the conversation's language.\n\n${transcript}`, '', [])
        blocks = [{ type: 'summary', text: summary }, { type: 'text', text: summary }]
      } catch (e) {
        status = 'error'
        blocks = [{ type: 'notice', level: 'error', text: errorText(e) }]
      }
      chats.updateMessage(chat.id, message.id, { blocks, status })
      runner.broadcast('turn_done', { chat_id: chat.id, message_id: message.id, status })
    })()
    return c.json({ message })
  })

  app.post('/comfyreel/bot/chats/:cid/branch', async (c) => {
    const chat = owned(c.req.param('cid'))
    const body = await jsonBody(c)
    if (!body.message_id) throw badRequest('message_id required')
    const branch = chats.branch(chat.id, String(body.message_id))
    if (!branch) throw notFound('message not found')
    runner.broadcast('chat_created', { chat: branch })
    return c.json({ chat: branch })
  })

  app.post('/comfyreel/bot/chats/:cid/asks/:aid/answer', async (c) => {
    const chat = owned(c.req.param('cid'))
    const ask = runner.asks.get(c.req.param('aid'))
    if (!ask || ask.chatId !== chat.id) throw new HttpError(409, 'ask not found or already resolved')
    let answer
    try { answer = parseAnswer(ask.spec, await jsonBody(c)) } catch (e) { throw new HttpError(422, errorText(e)) }
    runner.asks.resolve(ask.id, { status: 'answered', ...answer })
    return c.json({ ok: true }, 202)
  })

  app.get('/comfyreel/bot/workspace', (c) => {
    const project = c.req.query('project') ?? ''
    const path = c.req.query('path') ?? ''
    const root = workspacePath(ctx, project)
    if (!root) throw notFound('unknown project')
    if (!path) {
      if (!existsSync(root)) return c.json({ files: [] })
      const files: { path: string; size: number }[] = []
      const walk = (dir: string, rel: string) => {
        for (const f of readdirSync(dir, { withFileTypes: true })) {
          if (f.isDirectory()) walk(join(dir, f.name), `${rel}${f.name}/`)
          else files.push({ path: `${rel}${f.name}`, size: readFileSync(join(dir, f.name)).length })
        }
      }
      walk(root, '')
      return c.json({ files })
    }
    const file = workspacePath(ctx, project, path)
    if (!file || !existsSync(file) || !statSync(file).isFile()) throw notFound('no such file')
    return c.json({ path, text: readFileSync(file, 'utf8') })
  })

  // one-shot writing for canvas features (scripts, prompts, descriptions); kept running when the page goes away
  const jobs = new Map<string, { status: string; text?: string; error?: string; at: number }>()
  app.post('/comfyreel/bot/complete', async (c) => {
    if (!enabled()) throw off()
    const body = await jsonBody(c)
    const text = String(body.text ?? '').trim()
    const images = Array.isArray(body.images) ? body.images.map(String) : null
    if (!text || !images) throw badRequest('text and an images list are required')
    const run = () => complete(channels, text, String(body.system ?? ''), images, (src) => runner.attachment(src))
    const job = String(body.job ?? '')
    if (!job) {
      try { return c.json({ text: await run() }) } catch (e) { throw new HttpError(502, errorText(e)) }
    }
    jobs.set(job, { status: 'running', at: Date.now() })
    const work = run().then((t) => { jobs.set(job, { status: 'done', text: t, at: Date.now() }); return t }, (e) => { jobs.set(job, { status: 'error', error: errorText(e), at: Date.now() }); throw e })
    for (const [k, v] of jobs) if (Date.now() - v.at > 3_600_000) jobs.delete(k)
    try { return c.json({ text: await work }) } catch (e) { throw new HttpError(502, errorText(e)) }
  })
  app.get('/comfyreel/bot/complete/:job', (c) => {
    const entry = jobs.get(c.req.param('job'))
    if (!entry) return c.json({ status: 'unknown' })
    const { at: _at, ...rest } = entry
    return c.json(rest)
  })

  // the canvas page that runs commands, and its answers
  app.post('/comfyreel/mcp_client', async (c) => {
    const body = await jsonBody(c)
    relay.noteClient(String(body.client_id ?? ''), String(body.project ?? ''))
    return c.json({ ok: true })
  })
  app.post('/comfyreel/mcp_command_result', async (c) => {
    const { status, out } = relay.resolve(await jsonBody(c))
    return c.json(out, status as 200)
  })
}

/** A single answer from the text model (the vision model when there are pictures). */
export async function complete(channels: ChannelStore, text: string, system: string, images: string[], load?: (src: string) => Promise<{ data: string; mime: string }>): Promise<string> {
  const ref = channels.resolve(undefined, images.length ? 'vision' : 'text')
  const protocol = PROTOCOLS[ref.channel.protocol]
  if (!protocol.chat) throw new Error(`渠道“${ref.channel.name}”不支持对话`)
  const parts: ContentPart[] = [{ type: 'text', text }]
  if (images.length && load) for (const src of images.slice(0, 12)) parts.push({ type: 'image', ...(await load(src)) })
  const out = await protocol.chat(channels.conn(ref.channel, ref.secret, ref.model), ref.model.id, { system: system || undefined, messages: [{ role: 'user', content: parts.length > 1 ? parts : text }], temperature: 0.4 })
  return out.text.replace(/<think>[\s\S]*?<\/think>/g, '').trim()
}
