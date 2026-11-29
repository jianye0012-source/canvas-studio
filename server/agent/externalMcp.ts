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

interface Live { client: Client; tools: RemoteTool[]; error?: string; at: number }

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 20) || 'mcp'

/** Connects to the user's MCP servers on demand and keeps them open while the app runs. */
export class ExternalMcp {
  private live = new Map<string, Live>()
  private connecting = new Map<string, Promise<Live>>()

  constructor(private ctx: Ctx) {}

  list(): (McpServerConfig & { hasSecret: boolean; status: { connected: boolean; tools: number; error?: string } })[] {
    const rows = this.ctx.db.prepare('SELECT id, data, secret FROM mcp_servers ORDER BY pos').all() as { id: string; data: string; secret: string }[]
    return rows.map((r) => {
      const cfg = parseJson<McpServerConfig>(r.data, {} as McpServerConfig)
      const live = this.live.get(r.id)
      return { ...cfg, hasSecret: !!r.secret, status: { connected: !!live && !live.error, tools: live?.tools.length ?? 0, ...(live?.error ? { error: live.error } : {}) } }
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
    void this.disconnect(cfg.id)
    return cfg
  }

  async remove(id: string) {
    await this.disconnect(id)
    this.ctx.db.prepare('DELETE FROM mcp_servers WHERE id = ?').run(id)
  }

  async disconnect(id: string) {
    const live = this.live.get(id)
    this.live.delete(id)
    await live?.client.close().catch(() => {})
  }

  async closeAll() {
    for (const id of [...this.live.keys()]) await this.disconnect(id)
  }

  private async connect(id: string): Promise<Live> {
    const found = this.get(id)
    if (!found) throw new Error('MCP 服务不存在')
    const { cfg, secret } = found
    const client = new Client({ name: 'canvas-studio', version: this.ctx.cfg.version })
    try {
      if (cfg.transport === 'stdio') {
        await client.connect(new StdioClientTransport({
          command: cfg.command!, args: cfg.args ?? [], cwd: cfg.cwd || undefined,
          env: { ...process.env as Record<string, string>, ...(secret.env ?? {}) }, stderr: 'pipe',
        }))
      } else if (cfg.transport === 'sse') {
        await client.connect(new SSEClientTransport(new URL(cfg.url!), { requestInit: { headers: secret.headers ?? {} } }))
      } else {
        await client.connect(new StreamableHTTPClientTransport(new URL(cfg.url!), { requestInit: { headers: secret.headers ?? {} } }))
      }
      const listed = await client.listTools()
      const prefix = `mcp__${slug(cfg.name)}__`
      const tools = listed.tools.map((t) => ({
        server: cfg.id, serverName: cfg.name, name: t.name, qualified: (prefix + t.name).slice(0, 64), description: t.description ?? '',
        inputSchema: (t.inputSchema ?? { type: 'object', properties: {} }) as Record<string, unknown>,
      }))
      const live: Live = { client, tools, at: Date.now() }
      this.live.set(id, live)
      return live
    } catch (e) {
      await client.close().catch(() => {})
      const live: Live = { client, tools: [], error: errorText(e), at: Date.now() }
      this.live.set(id, live)
      throw e
    }
  }

  private ensure(id: string): Promise<Live> {
    const live = this.live.get(id)
    if (live && !live.error) return Promise.resolve(live)
    if (live?.error && Date.now() - live.at < 30_000) return Promise.reject(new Error(live.error))
    let p = this.connecting.get(id)
    if (!p) {
      p = this.connect(id).finally(() => this.connecting.delete(id))
      this.connecting.set(id, p)
    }
    return p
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

  async call(tool: RemoteTool, args: Record<string, unknown>): Promise<ToolResult> {
    const live = await this.ensure(tool.server)
    const res = await live.client.callTool({ name: tool.name, arguments: args }) as { content?: any[]; isError?: boolean; structuredContent?: unknown }
    const text = (res.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('\n') || (res.structuredContent ? JSON.stringify(res.structuredContent) : '')
    const images = (res.content ?? []).filter((c) => c.type === 'image' && c.data).map((c) => ({ data: c.data, mime: c.mimeType ?? 'image/png' }))
    return { text, images, isError: !!res.isError }
  }
}

function clean(map?: Record<string, string>) {
  if (!map) return undefined
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(map)) if (k.trim()) out[k.trim()] = String(v ?? '')
  return out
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
