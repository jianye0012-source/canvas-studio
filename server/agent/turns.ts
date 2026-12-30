import type { Ctx } from '../context'
import type { ChannelStore } from '../channels/store'
import { PROTOCOLS } from '../channels/store'
import type { ChatMessage, ContentPart, ToolSpec } from '../channels/protocol'
import { errorText } from '../http'
import { localPathOf } from '../files'
import { jpegOf } from '../media'
import { Asks, ASK_TIMEOUT_MS } from './asks'
import type { ChatStore, Chat, Message } from './store'
import type { ExternalMcp, RemoteTool } from './externalMcp'
import { callTool } from './tools/index'
import type { ToolCtx, ToolDef } from './tools/types'
import { AGENT_GUIDE } from './guide'

export const PROVIDER_ID = 'canvas-agent'

const MAX_STEPS = 80
const HISTORY_CHARS = 24_000
const TOOL_RESULT_CAP = 24_000
const EVENT = 'comfyreel-bot'

export interface TurnInput { text: string; providerText: string; attachments: { data: string; mime: string }[]; userMsg: Message; client: string }

interface Active { chatId: string; messageId: string; blocks: Record<string, any>[]; ctl: AbortController; started: number }

/**
 * Whether the queue starts again after a turn ends. A user stop holds it (the page shows "these wait for you"),
 * unless the stop was asked for by "send now", which should take one click rather than two.
 */
export function resumesQueue(status: 'done' | 'error' | 'stopped', queued: number, forced: boolean): boolean {
  return status !== 'stopped' || forced || queued === 0
}

/** Runs agent turns with the chat model of the channels and the canvas tools; pages follow them on the socket. */
export class TurnRunner {
  active = new Map<string, Active>()
  queued = new Map<string, TurnInput[]>()
  asks = new Asks()
  /** Chats where "send now" already stopped the turn: its end must start that message, not hold the queue. */
  private forceDrain = new Set<string>()

  constructor(
    private ctx: Ctx,
    private chats: ChatStore,
    private channels: ChannelStore,
    private tools: () => Record<string, ToolDef>,
    private external: ExternalMcp,
    private settings: () => Record<string, unknown>,
  ) {}

  broadcast(event: string, payload: Record<string, unknown>) {
    this.ctx.hub.send(EVENT, { event, ...payload })
  }

  /** The chat model the agent uses: the one picked in Agent settings, else the default agent or text model. */
  modelRef(): string | undefined {
    const picked = String(this.settings()[`bot-model-${PROVIDER_ID}`] ?? '')
    if (picked) return picked
    const d = this.channels.defaults()
    return d.agent ?? d.text
  }

  begin(chat: Chat, input: TurnInput): Message {
    const assistant = this.chats.addMessage({ chat_id: chat.id, role: 'assistant', blocks: [], status: 'streaming' })
    const state: Active = { chatId: chat.id, messageId: assistant.id, blocks: [], ctl: new AbortController(), started: Date.now() }
    this.active.set(chat.id, state)
    this.broadcast('turn_start', { chat_id: chat.id, user_message: input.userMsg, assistant_message: assistant })
    void this.run(chat, input, state)
    return assistant
  }

  enqueue(chat: Chat, input: TurnInput) {
    const list = this.queued.get(chat.id) ?? []
    list.push(input)
    this.queued.set(chat.id, list)
    this.broadcast('message_queued', { chat_id: chat.id, user_message: input.userMsg })
  }

  async stop(chatId: string) {
    this.asks.cancelChat(chatId)
    this.active.get(chatId)?.ctl.abort()
  }

  /** Aborts every running turn; called before the database and the socket hub close. */
  stopAll() {
    for (const state of this.active.values()) state.ctl.abort()
    this.queued.clear()
    this.forceDrain.clear()
  }

  dropQueued(chatId: string, ids: string[]) {
    const list = (this.queued.get(chatId) ?? []).filter((q) => !ids.includes(q.userMsg.id))
    this.queued.set(chatId, list)
    this.chats.deleteMessages(chatId, ids)
    this.broadcast('messages_deleted', { chat_id: chatId, message_ids: ids })
  }

  async sendQueuedNow(chatId: string, id: string) {
    const list = this.queued.get(chatId) ?? []
    const item = list.find((q) => q.userMsg.id === id)
    if (!item) return
    this.queued.set(chatId, [item, ...list.filter((q) => q !== item)])
    if (!this.active.has(chatId)) return this.drain(chatId)
    this.forceDrain.add(chatId)
    await this.stop(chatId)
  }

  private drain(chatId: string) {
    const list = this.queued.get(chatId) ?? []
    const next = list.shift()
    this.queued.set(chatId, list)
    const chat = this.chats.get(chatId)
    if (!next || !chat) return
    this.chats.updateMessage(chatId, next.userMsg.id, { status: 'done' })
    this.begin(chat, { ...next, userMsg: { ...next.userMsg, status: 'done' } })
  }

  private push(state: Active, block: Record<string, any>, event: string, extra: Record<string, unknown> = {}) {
    state.blocks.push(block)
    this.broadcast(event, { chat_id: state.chatId, message_id: state.messageId, ...block, ...extra })
  }

  private grow(state: Active, type: 'text' | 'thinking', text: string) {
    const last = state.blocks[state.blocks.length - 1]
    if (last?.type === type && !last.interim) last.text = (last.text ?? '') + text
    else state.blocks.push({ type, text })
    this.broadcast(type === 'text' ? 'turn_delta' : 'turn_thinking', { chat_id: state.chatId, message_id: state.messageId, text })
  }

  private save(state: Active) {
    this.chats.updateMessage(state.chatId, state.messageId, { blocks: state.blocks })
  }

  /** The chat so far as model messages: text of earlier turns, newest kept within a budget. */
  private history(chatId: string, current: string[]): ChatMessage[] {
    const out: ChatMessage[] = []
    let total = 0
    const all = this.chats.messages(chatId).filter((m) => !current.includes(m.id) && m.status !== 'queued')
    for (const m of [...all].reverse()) {
      const text = m.blocks.filter((b) => b.type === 'text' && !b.interim).map((b) => b.text ?? '').join('\n').trim()
        || (m.role === 'user' ? m.blocks.filter((b) => b.type === 'text').map((b) => b.text).join('\n') : '')
      const summary = m.blocks.find((b) => b.type === 'summary')?.text
      const body = summary ? `[Summary of the conversation before this point]\n${summary}` : text
      if (!body) continue
      total += body.length
      if (total > HISTORY_CHARS) break
      out.unshift({ role: m.role, content: body })
      if (summary) break
    }
    return out
  }

  private async run(chat: Chat, input: TurnInput, state: Active) {
    let status: 'done' | 'error' | 'stopped' = 'done'
    let usage: Record<string, unknown> | undefined
    try {
      const ref = this.channels.resolve(this.modelRef(), 'agent')
      const protocol = PROTOCOLS[ref.channel.protocol]
      if (!protocol.chat) throw new Error(`渠道“${ref.channel.name}”不支持对话，请在 Agent 设置里换一个文字模型`)
      const conn = this.channels.conn(ref.channel, ref.secret, ref.model)
      const local = this.tools()
      let remote: RemoteTool[] = []
      try { remote = await this.external.tools() } catch { /* their errors show in settings */ }
      const specs: ToolSpec[] = [
        ...Object.entries(local).map(([name, d]) => ({ name, description: d.description, parameters: d.inputSchema })),
        ...remote.map((t) => ({ name: t.qualified, description: `[${t.serverName}] ${t.description}`, parameters: t.inputSchema })),
      ]
      const vision = ref.model.kinds.includes('vision')
      const userContent: ContentPart[] = [{ type: 'text', text: input.providerText }]
      if (vision) for (const a of input.attachments) userContent.push({ type: 'image', data: a.data, mime: a.mime })
      const messages: ChatMessage[] = [...this.history(chat.id, [input.userMsg.id, state.messageId]), { role: 'user', content: userContent.length > 1 ? userContent : input.providerText }]
      const toolCtx: ToolCtx = {
        project: chat.project, chatId: chat.id, client: input.client, signal: state.ctl.signal,
        askMode: this.chats.get(chat.id)?.run_mode === 'ask',
        setAuto: () => { const c = this.chats.update(chat.id, { run_mode: 'auto' }); toolCtx.askMode = false; this.broadcast('chat_updated', { chat: c }) },
        turn: {
          messageId: state.messageId,
          blocks: state.blocks,
          notice: (block) => { this.push(state, block, 'turn_notice'); this.save(state) },
          ask: async (spec, timeoutMs = ASK_TIMEOUT_MS) => {
            const ask = this.asks.create(chat.id, state.messageId, spec, timeoutMs)
            const block: Record<string, any> = { type: 'ask', ask_id: ask.id, status: 'pending', ...spec }
            state.blocks.push(block)
            this.save(state)
            this.broadcast('turn_ask', { chat_id: chat.id, message_id: state.messageId, ask_id: ask.id, ...spec })
            const outcome = await ask.done
            Object.assign(block, outcome)
            this.save(state)
            this.broadcast('turn_ask_resolved', { chat_id: chat.id, message_id: state.messageId, ask_id: ask.id, ...outcome })
            return outcome
          },
        },
      }
      const system = `${AGENT_GUIDE}\n\nThe chat is on canvas project ${chat.project}.`
      for (let step = 0; ; step++) {
        if (state.ctl.signal.aborted) { status = 'stopped'; break }
        if (step >= MAX_STEPS) { this.push(state, { type: 'notice', level: 'warn', code: 'too_many_steps', text: '步数太多，Agent 已停下。' }, 'turn_notice'); break }
        const out = await protocol.chat(conn, ref.model.id, {
          system, messages, tools: specs, temperature: 0.3, signal: state.ctl.signal,
          webSearch: !!this.settings()['bot-web-search'],
          onDelta: (t) => this.grow(state, 'text', t),
          onReasoning: (t) => this.grow(state, 'thinking', t),
        })
        if (out.usage) usage = { context_tokens: out.usage.input, output_tokens: out.usage.output }
        if (!out.toolCalls.length) break
        // the text before a tool call is a working note
        for (let i = state.blocks.length - 1; i >= 0 && state.blocks[i].type !== 'tool_result'; i--) if (state.blocks[i].type === 'text') state.blocks[i].interim = true
        this.broadcast('turn_interim', { chat_id: chat.id, message_id: state.messageId })
        messages.push({ role: 'assistant', content: out.text, tool_calls: out.toolCalls })
        for (const call of out.toolCalls) {
          if (state.ctl.signal.aborted) break
          this.push(state, { type: 'tool_use', name: call.name, input: call.arguments, id: call.id }, 'turn_tool_use')
          this.save(state)
          const started = Date.now()
          const ext = remote.find((t) => t.qualified === call.name)
          let res
          try {
            res = ext ? await this.external.call(ext, call.arguments, state.ctl.signal) : await callTool(local, call.name, call.arguments, toolCtx)
          } catch (e) {
            res = { text: `[error] ${errorText(e)}`, images: [], isError: true }
          }
          const text = res.text.length > TOOL_RESULT_CAP ? `${res.text.slice(0, TOOL_RESULT_CAP)}\n…[truncated ${res.text.length - TOOL_RESULT_CAP} chars]` : res.text
          this.push(state, { type: 'tool_result', name: call.name, text: text.slice(0, 4000), status: res.isError ? 'error' : 'ok', id: call.id, duration_ms: Date.now() - started }, 'turn_tool_result')
          this.save(state)
          messages.push({ role: 'tool', tool_call_id: call.id, name: call.name, content: res.isError ? `[tool error] ${text}` : text })
          if (res.images.length && vision) messages.push({ role: 'user', content: [{ type: 'text', text: `Images returned by ${call.name}:` }, ...res.images.slice(0, 8).map((im) => ({ type: 'image' as const, data: im.data, mime: im.mime }))] })
        }
      }
      if (!state.blocks.some((b) => b.type === 'tool_use') && /\b(add_node|update_node|run_nodes|apply_tool|create_script|script_action|edit_timeline|director_apply)\b/.test(state.blocks.filter((b) => b.type === 'text').map((b) => b.text).join('\n'))) {
        this.push(state, { type: 'notice', level: 'warn', code: 'turn_no_tool_calls', text: '这一轮没有调用任何工具，文字里说的操作并没有真正执行，画布没有变化。' }, 'turn_notice')
      }
    } catch (e) {
      if (state.ctl.signal.aborted) status = 'stopped'
      else {
        status = 'error'
        this.push(state, { type: 'notice', level: 'error', code: 'turn_failed', text: errorText(e) }, 'turn_notice')
      }
    } finally {
      this.chats.updateMessage(chat.id, state.messageId, { blocks: state.blocks, status: status === 'done' ? 'done' : status, ...(usage ? { usage } : {}) })
      this.active.delete(chat.id)
      let title: string | undefined
      const fresh = this.chats.get(chat.id)
      if (fresh && !fresh.title && input.text) {
        title = input.text.replace(/\s+/g, ' ').slice(0, 48)
        this.chats.update(chat.id, { title })
      }
      this.broadcast('turn_done', { chat_id: chat.id, message_id: state.messageId, status, ...(title ? { title } : {}) })
      const forced = this.forceDrain.delete(chat.id)
      if (!resumesQueue(status, this.queued.get(chat.id)?.length ?? 0, forced)) {
        this.broadcast('queue_held', { chat_id: chat.id, message_ids: (this.queued.get(chat.id) ?? []).map((q) => q.userMsg.id) })
      } else this.drain(chat.id)
    }
  }

  /** A JPEG of an attached picture or video frame, for a model that reads images. */
  async attachment(src: string): Promise<{ data: string; mime: string }> {
    const path = localPathOf(this.ctx, src)
    return { data: (await jpegOf(path, 1024)).toString('base64'), mime: 'image/jpeg' }
  }
}
