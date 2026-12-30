import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js'
import type { Hono } from 'hono'

import type { Ctx } from '../context'
import { newId, nowMs } from '../db'
import { HttpError, errorText, jsonBody, parseJson } from '../http'
import type { ToolResult } from './tools/types'

/** An MCP server the user added, whose tools the built-in agent can use. */
export interface McpServerConfig {
  id: string
  name: string
  transport: 'stdio' | 'http' | 'sse'
  command?: string
  args?: string[]
  cwd?: string
  url?: string
  enabled: boolean
  /** tools the user turned off */
  disabled?: string[]
  note?: string
}

/** The secret part: environment variables for stdio, request headers for http/sse. */
interface McpSecret { env?: Record<string, string>; headers?: Record<string, string> }

export interface RemoteTool { server: string; serverName: string; name: string; qualified: string; description: string; inputSchema: Record<string, unknown> }

interface Live { client: Client; tools: RemoteTool[]; at: number; epoch: number }

/** A connection attempt in flight: tracked so disconnect can cancel it and wait for its child process to go away. */
interface PendingConnect { epoch: number; promise: Promise<Live>; client: Client; abort: AbortController }

interface ConnectError { message: string; at: number }

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 20) || 'mcp'
const RETRY_AFTER_ERROR_MS = 30_000

/** Connects to the user's MCP servers on demand and keeps them open while the app runs. */
export class ExternalMcp {
  private live = new Map<string, Live>()
  private connecting = new Map<string, PendingConnect>()
  private disconnecting = new Map<string, Promise<void>>()
  /** why the last connection attempt of a server failed; shown in settings and reused as a short backoff */
  private errors = new Map<string, ConnectError>()
  /** bumped by every disconnect: a connect that started in an older epoch must not publish its client */
  private epoch = new Map<string, number>()
  /** set by closeAll: once shutdown started no new child process may be spawned */
  private closing = false

  constructor(private ctx: Ctx) {}

  list(): (McpServerConfig & { hasSecret: boolean; status: { connected: boolean; tools: number; error?: string } })[] {
    const rows = this.ctx.db.prepare('SELECT id, data, secret FROM mcp_servers ORDER BY pos').all() as { id: string; data: string; secret: string }[]
    return rows.map((r) => {
      const cfg = parseJson<McpServerConfig>(r.data, {} as McpServerConfig)
      const live = this.live.get(r.id)
      const error = this.errors.get(r.id)
      return { ...cfg, hasSecret: !!r.secret, status: { connected: !!live, tools: live?.tools.length ?? 0, ...(error ? { error: error.message } : {}) } }
    })
  }

  private get(id: string): { cfg: McpServerConfig; secret: McpSecret } | null {
    const r = this.ctx.db.prepare('SELECT data, secret FROM mcp_servers WHERE id = ?').get(id) as { data: string; secret: string } | undefined
    if (!r) return null
    return { cfg: parseJson<McpServerConfig>(r.data, {} as McpServerConfig), secret: parseJson<McpSecret>(this.ctx.secrets.decrypt(r.secret), {}) }
  }

  save(input: Partial<McpServerConfig> & { secret?: McpSecret }, id?: string): McpServerConfig {
    const cur = id ? this.get(id) : null
    if (id && !cur) throw new HttpError(404, 'MCP 服务不存在')
    const cfg: McpServerConfig = {
      id: id ?? newId(6),
      name: String(input.name ?? cur?.cfg.name ?? 'MCP 服务'),
      transport: (input.transport ?? cur?.cfg.transport ?? 'stdio') as McpServerConfig['transport'],
      command: input.command ?? cur?.cfg.command,
      args: input.args ?? cur?.cfg.args ?? [],
      cwd: input.cwd ?? cur?.cfg.cwd,
      url: input.url ?? cur?.cfg.url,
      enabled: input.enabled ?? cur?.cfg.enabled ?? true,
      disabled: input.disabled ?? cur?.cfg.disabled ?? [],
      note: input.note ?? cur?.cfg.note ?? '',
    }
    if (cfg.transport === 'stdio' && !cfg.command?.trim()) throw new HttpError(400, '请填写启动命令')
    if (cfg.transport !== 'stdio' && !/^https?:\/\//.test(cfg.url ?? '')) throw new HttpError(400, '请填写以 http(s):// 开头的地址')
    const secret = input.secret ? { env: clean(input.secret.env), headers: clean(input.secret.headers) } : cur?.secret ?? {}
    const sealed = this.ctx.secrets.encrypt(JSON.stringify(secret))
    const now = nowMs()
    if (cur) this.ctx.db.prepare('UPDATE mcp_servers SET data = ?, secret = ?, updated = ? WHERE id = ?').run(JSON.stringify(cfg), sealed, now, cfg.id)
    else {
      const pos = ((this.ctx.db.prepare('SELECT MAX(pos) AS m FROM mcp_servers').get() as { m: number | null }).m ?? 0) + 1
      this.ctx.db.prepare('INSERT INTO mcp_servers (id, data, secret, pos, created, updated) VALUES (?, ?, ?, ?, ?, ?)').run(cfg.id, JSON.stringify(cfg), sealed, pos, now, now)
    }
    void this.disconnect(cfg.id).catch(() => {})
    return cfg
  }

  async remove(id: string) {
    await this.disconnect(id)
    this.ctx.db.prepare('DELETE FROM mcp_servers WHERE id = ?').run(id)
  }

  /** Close one server. Concurrent calls share one teardown; a connect still in flight is cancelled first. */
  async disconnect(id: string): Promise<void> {
    const busy = this.disconnecting.get(id)
    if (busy) return busy
    let tracked: Promise<void>
    tracked = this.doDisconnect(id).finally(() => {
      if (this.disconnecting.get(id) === tracked) this.disconnecting.delete(id)
    })
    this.disconnecting.set(id, tracked)
    return tracked
  }

  private async doDisconnect(id: string): Promise<void> {
    // invalidate every connect that started before this point, then cancel the one in flight (its
    // initialize request may be waiting for a server that never answers)
    this.epoch.set(id, this.epochOf(id) + 1)
    this.errors.delete(id)
    const pending = this.connecting.get(id)
    if (pending) {
      pending.abort.abort()
      await pending.client.close().catch(() => {})
      await pending.promise.catch(() => {})
    }
    const live = this.live.get(id)
    // a connection that began after this disconnect (epoch === current) is left alone
    if (live && live.epoch < this.epochOf(id)) {
      this.live.delete(id)
      await live.client.close().catch(() => {})
    }
  }

  /** Stop every server; resolves only after the child processes have exited. */
  async closeAll(): Promise<void> {
    this.closing = true
    // teardown may have been started before shutdown (save/remove): reuse it, then loop again for
    // anything it left behind, because a connect that began after that disconnect keeps its epoch
    for (;;) {
      const ids = new Set([...this.live.keys(), ...this.connecting.keys(), ...this.disconnecting.keys()])
      if (!ids.size) return
      await Promise.all([...ids].map((id) => this.disconnect(id)))
    }
  }

  private epochOf(id: string): number {
    return this.epoch.get(id) ?? 0
  }

  private transportFor(cfg: McpServerConfig, secret: McpSecret) {
    if (cfg.transport === 'stdio') {
      return new StdioClientTransport({
        command: cfg.command!, args: cfg.args ?? [], cwd: cfg.cwd || undefined,
        env: { ...process.env as Record<string, string>, ...(secret.env ?? {}) }, stderr: 'pipe',
      })
    }
    if (cfg.transport === 'sse') return new SSEClientTransport(new URL(cfg.url!), { requestInit: { headers: secret.headers ?? {} } })
    return new StreamableHTTPClientTransport(new URL(cfg.url!), { requestInit: { headers: secret.headers ?? {} } })
  }

  private async connect(id: string, epoch: number, client: Client, signal: AbortSignal): Promise<Live> {
    try {
      const found = this.get(id)
      if (!found) throw new Error('MCP 服务不存在')
      // close() may have run before the transport existed: never spawn a process after an abort
      if (signal.aborted) throw cancelled()
      await client.connect(this.transportFor(found.cfg, found.secret))
      if (signal.aborted) throw cancelled()
      const listed = await client.listTools()
      if (signal.aborted || epoch !== this.epochOf(id) || this.closing) throw cancelled()
      const prefix = `mcp__${slug(found.cfg.name)}__`
      const tools = listed.tools.map((t) => ({
        server: found.cfg.id, serverName: found.cfg.name, name: t.name, qualified: (prefix + t.name).slice(0, 64), description: t.description ?? '',
        inputSchema: (t.inputSchema ?? { type: 'object', properties: {} }) as Record<string, unknown>,
      }))
      const live: Live = { client, tools, at: Date.now(), epoch }
      this.live.set(id, live)
      this.errors.delete(id)
      return live
    } catch (e) {
      // a half-initialized client owns a transport (and possibly a child process): close both,
      // and keep the map free of an entry that can never be used
      await client.close().catch(() => {})
      if (epoch === this.epochOf(id) && !signal.aborted && !this.closing) {
        this.errors.set(id, { message: errorText(e), at: Date.now() })
      }
      throw e
    }
  }

  private async ensure(id: string): Promise<Live> {
    for (;;) {
      const live = this.live.get(id)
      if (live) return live
      const error = this.errors.get(id)
      if (error && Date.now() - error.at < RETRY_AFTER_ERROR_MS) throw new Error(error.message)
      if (this.closing) throw new Error('MCP 服务正在关闭')
      const epoch = this.epochOf(id)
      const pending = this.connecting.get(id)
      if (pending) {
        if (pending.epoch === epoch) return pending.promise
        // a disconnect is cancelling this attempt: wait for its child to go, then connect afresh
        await pending.promise.catch(() => {})
        continue
      }
      const client = new Client({ name: 'canvas-studio', version: this.ctx.cfg.version })
      const abort = new AbortController()
      let tracked: Promise<Live>
      tracked = this.connect(id, epoch, client, abort.signal).finally(() => {
        if (this.connecting.get(id)?.promise === tracked) this.connecting.delete(id)
      })
      this.connecting.set(id, { epoch, promise: tracked, client, abort })
      return tracked
    }
  }

  /** ensure() that a stopped turn can interrupt: aborting cancels the pending connect (and its child) too. */
  private async ensureFor(id: string, signal?: AbortSignal): Promise<Live> {
    if (!signal) return this.ensure(id)
    if (signal.aborted) throw abortError()
    let aborting = false
    let rejectAbort!: (e: Error) => void
    const aborted = new Promise<never>((_, reject) => { rejectAbort = reject })
    const onAbort = () => {
      if (aborting) return
      aborting = true
      void this.disconnect(id).catch(() => {}).then(() => rejectAbort(abortError()))
    }
    signal.addEventListener('abort', onAbort, { once: true })
    try {
      if (signal.aborted) onAbort()
      const connecting = this.ensure(id)
      const guarded = connecting.then((v) => (aborting ? aborted : v), (e) => {
        if (aborting) return aborted
        throw e
      })
      return await Promise.race([guarded, aborted])
    } finally {
      signal.removeEventListener('abort', onAbort)
    }
  }

  async test(id: string) {
    await this.disconnect(id)
    try {
      const live = await this.ensure(id)
      return { ok: true, tools: live.tools.map((t) => ({ name: t.name, description: t.description })) }
    } catch (e) {
      return { ok: false, error: errorText(e) }
    }
  }

  /** Tools of every enabled server that answers; a server that fails is left out with its error. */
  async tools(): Promise<RemoteTool[]> {
    const out: RemoteTool[] = []
    for (const s of this.list()) {
      if (!s.enabled) continue
      try {
        const live = await this.ensure(s.id)
        out.push(...live.tools.filter((t) => !s.disabled?.includes(t.name)))
      } catch { /* listed with its error in settings */ }
    }
    return out
  }

  async call(tool: RemoteTool, args: Record<string, unknown>, signal?: AbortSignal): Promise<ToolResult> {
    if (signal?.aborted) throw abortError()
    const live = await this.ensureFor(tool.server, signal)
    if (signal?.aborted) {
      await this.dropLive(tool.server, live)
      throw abortError()
    }
    const work = live.client.callTool({ name: tool.name, arguments: args }, undefined, signal ? { signal } : undefined) as Promise<{ content?: any[]; isError?: boolean; structuredContent?: unknown }>
    const res = signal ? await this.raceAbort(tool.server, live, work, signal) : await work
    const text = (res.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('\n') || (res.structuredContent ? JSON.stringify(res.structuredContent) : '')
    const images = (res.content ?? []).filter((c) => c.type === 'image' && c.data).map((c) => ({ data: c.data, mime: c.mimeType ?? 'image/png' }))
    return { text, images, isError: !!res.isError }
  }

  /** A stopped turn must not wait for the SDK's 60s timeout: on abort close the connection (and its child) before rejecting. */
  private async raceAbort<T>(id: string, live: Live, work: Promise<T>, signal: AbortSignal): Promise<T> {
    let aborting = false
    let rejectAbort!: (e: Error) => void
    const aborted = new Promise<never>((_, reject) => { rejectAbort = reject })
    const onAbort = () => {
      if (aborting) return
      aborting = true
      void this.dropLive(id, live).catch(() => {}).then(() => rejectAbort(abortError()))
    }
    signal.addEventListener('abort', onAbort, { once: true })
    try {
      // the signal may have fired between the check in call() and this listener
      if (signal.aborted) onAbort()
      // once aborting, both a late reply and the connection-closed error wait for the teardown above
      const guarded = work.then((v) => (aborting ? aborted : v), (e) => {
        if (aborting) return aborted
        throw e
      })
      return await Promise.race([guarded, aborted])
    } finally {
      signal.removeEventListener('abort', onAbort)
    }
  }

  private async dropLive(id: string, live: Live): Promise<void> {
    if (this.live.get(id) === live) this.live.delete(id)
    await live.client.close().catch(() => {})
  }
}

function clean(map?: Record<string, string>) {
  if (!map) return undefined
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(map)) if (k.trim()) out[k.trim()] = String(v ?? '')
  return out
}

function abortError(): Error {
  const err = new Error('已停止：MCP 工具调用被取消')
  err.name = 'AbortError'
  return err
}

function cancelled(): Error {
  const err = new Error('MCP 连接已取消')
  err.name = 'AbortError'
  return err
}

export function externalMcpRoutes(app: Hono, ctx: Ctx, mcp: ExternalMcp) {
  app.get('/api/mcp-servers', (c) => c.json({ servers: mcp.list(), self: selfInfo(ctx) }))
  app.post('/api/mcp-servers', async (c) => c.json(mcp.save(await jsonBody(c))))
  app.patch('/api/mcp-servers/:id', async (c) => c.json(mcp.save(await jsonBody(c), c.req.param('id'))))
  app.delete('/api/mcp-servers/:id', async (c) => {
    await mcp.remove(c.req.param('id'))
    return c.json({ ok: true })
  })
  app.post('/api/mcp-servers/:id/test', async (c) => c.json(await mcp.test(c.req.param('id'))))
}

/** How outside MCP clients (Claude Desktop, Cursor, Codex...) reach this app's canvas tools. */
export function selfInfo(ctx: Ctx) {
  const url = `${ctx.origin()}/mcp`
  return {
    url,
    configJson: JSON.stringify({ mcpServers: { 'canvas-studio': { url } } }, null, 2),
    note: '画布工具由打开该项目的画布页面执行：外部客户端调用前，请在本应用中打开对应画布。',
  }
}
