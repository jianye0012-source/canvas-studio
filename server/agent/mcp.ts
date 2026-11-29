import type { Context, Hono } from 'hono'

import { newId } from '../db'
import { callTool } from './tools/index'
import type { ToolCtx, ToolDef } from './tools/types'

const VERSIONS = ['2024-11-05', '2025-03-26', '2025-06-18']
const DEFAULT_VERSION = '2025-06-18'

const INSTRUCTIONS = 'Window into Canvas Studio, a node canvas for AI image and video creation. Call get_canvas first. Every canvas tool is executed by the open Canvas Studio page of the project; without it they fail with a timeout. run_nodes and apply_tool return at once: wait_nodes on the ids, then view_nodes to check the result. In replies to the user call nodes by their name; node ids are for tool calls only.'

const rpc = (id: unknown, result: unknown) => ({ jsonrpc: '2.0', id, result })
const rpcError = (id: unknown, code: number, message: string) => ({ jsonrpc: '2.0', id, error: { code, message } })

/** What an MCP client without a chat may not run while "external clients can generate" is off. */
const GENERATING = ['run_nodes', 'apply_tool', 'script_action', 'assemble_cut']

/**
 * The canvas MCP server over HTTP (JSON-RPC, one request per POST), for outside clients such as Claude Desktop, Cursor or Codex.
 * The built-in agent calls the same tools in process.
 */
export function mcpRoutes(app: Hono, deps: { tools: () => Record<string, ToolDef>; enabled: () => boolean; externalRuns: () => boolean; projectOf: (c: Context) => string; version: string }) {
  const handle = async (c: Context) => {
    if (!deps.enabled()) return c.json(rpcError(null, -32000, 'Canvas Studio MCP is off: turn it on in Settings → MCP'), 403)
    let msg: any
    try { msg = await c.req.json() } catch { return c.json(rpcError(null, -32700, 'parse error'), 400) }
    if (Array.isArray(msg)) return c.json(rpcError(null, -32600, 'batch requests are not supported'), 400)
    if (!msg || msg.jsonrpc !== '2.0') return c.json(rpcError(null, -32600, 'invalid JSON-RPC 2.0 message'), 400)
    if (!('id' in msg)) return c.body(null, 202)
    const params = msg.params ?? {}
    const tools = deps.tools()
    switch (msg.method) {
      case 'initialize': {
        const version = VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : DEFAULT_VERSION
        c.header('Mcp-Session-Id', newId(16))
        return c.json(rpc(msg.id, { protocolVersion: version, capabilities: { tools: {} }, serverInfo: { name: 'canvas-studio', title: 'Canvas Studio', version: deps.version }, instructions: INSTRUCTIONS }))
      }
      case 'ping': return c.json(rpc(msg.id, {}))
      case 'tools/list':
        return c.json(rpc(msg.id, { tools: Object.entries(tools).filter(([, d]) => !d.needsChat).map(([name, d]) => ({ name, description: d.description, inputSchema: d.inputSchema })) }))
      case 'tools/call': {
        const name = String(params.name ?? '')
        if (!tools[name] || tools[name].needsChat) return c.json(rpcError(msg.id, -32602, `unknown tool ${name}`))
        if (GENERATING.includes(name) && !deps.externalRuns()) {
          return c.json(rpc(msg.id, { content: [{ type: 'text', text: 'Generating from an external MCP client is turned off. Ask the user to turn on "External MCP clients can generate" in Canvas Studio settings, then call this tool again.' }], isError: true }))
        }
        const ctx: ToolCtx = { project: deps.projectOf(c), chatId: '', client: '' }
        const res = await callTool(tools, name, params.arguments ?? {}, ctx)
        return c.json(rpc(msg.id, { content: [{ type: 'text', text: res.text }, ...res.images.map((im) => ({ type: 'image', data: im.data, mimeType: im.mime }))], isError: res.isError }))
      }
      case 'resources/list': return c.json(rpc(msg.id, { resources: [] }))
      case 'resources/templates/list': return c.json(rpc(msg.id, { resourceTemplates: [] }))
      case 'prompts/list': return c.json(rpc(msg.id, { prompts: [] }))
      default: return c.json(rpcError(msg.id, -32601, `method not found: ${msg.method}`))
    }
  }
  for (const path of ['/mcp', '/comfyreel/mcp']) {
    app.post(path, handle)
    app.get(path, (c) => c.json({ error: 'SSE streams are not supported; POST JSON-RPC messages instead' }, 405))
    app.delete(path, (c) => c.body(null, 200))
  }
}
