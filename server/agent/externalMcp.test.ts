/**
 * Lifecycle tests for ExternalMcp.
 *
 * These are integration tests: every case spawns a real stdio MCP server with
 * `process.execPath -e <script>` and checks both the JavaScript state and the
 * child OS process. They cover
 *   1. aborting a `call` rejects fast (not the SDK's 60s default timeout) and kills the child,
 *   2. `disconnect` while `initialize` is still pending cancels the connect without leaving a child,
 *   3. aborting while the connect itself is still initializing also cancels and cleans up,
 *   4. `closeAll` waits for the child to actually exit (even a server that ignores SIGTERM),
 *   5. a failed `initialize` closes the transport and leaves no half-connected client in the maps.
 *
 * The one part not exercised here is TurnRunner passing `state.ctl.signal` into `call`:
 * building a full chat/channel/module fixture for one argument is disproportionate, so that
 * call site is covered by `npm run typecheck` and code review instead.
 */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import type { Ctx } from '../context'
import { openDb } from '../db'
import { ExternalMcp, type McpServerConfig, type RemoteTool } from './externalMcp'

type FakeMode = 'normal' | 'slow-init' | 'fail-init' | 'stubborn'

/** A tiny newline-delimited JSON-RPC MCP server: enough for the SDK client to connect, list and call. */
function fakeServer(mode: FakeMode, pidFile: string): string {
  return `
const fs = require('node:fs')
const readline = require('node:readline')
const mode = ${JSON.stringify(mode)}
fs.writeFileSync(${JSON.stringify(pidFile)}, String(process.pid))
if (mode === 'stubborn') process.on('SIGTERM', () => {})
if (mode === 'stubborn' || mode === 'fail-init') setInterval(() => {}, 1000)
function send(o) { process.stdout.write(JSON.stringify(o) + '\\n') }
const rl = readline.createInterface({ input: process.stdin })
rl.on('line', (line) => {
  let msg
  try { msg = JSON.parse(line) } catch { return }
  if (msg.method === 'initialize') {
    const reply = () => send({ jsonrpc: '2.0', id: msg.id, result: {
      protocolVersion: (msg.params && msg.params.protocolVersion) || '2025-06-18',
      capabilities: { tools: {} },
      serverInfo: { name: 'fake-mcp', version: '0.0.1' },
    } })
    if (mode === 'slow-init') setTimeout(reply, 1500)
    else if (mode === 'fail-init') send({ jsonrpc: '2.0', id: msg.id, error: { code: -32000, message: 'initialize rejected' } })
    else reply()
  } else if (msg.method === 'tools/list') {
    send({ jsonrpc: '2.0', id: msg.id, result: { tools: [
      { name: 'slow', description: 'never answers', inputSchema: { type: 'object', properties: {} } },
      { name: 'echo', description: 'answers at once', inputSchema: { type: 'object', properties: {} } },
    ] } })
  } else if (msg.method === 'tools/call') {
    if (msg.params && msg.params.name === 'slow') return
    send({ jsonrpc: '2.0', id: msg.id, result: { content: [{ type: 'text', text: 'pong' }] } })
  } else if (msg.id !== undefined) {
    send({ jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: 'method not found' } })
  }
})
`
}

interface Fixture {
  mcp: ExternalMcp
  id: string
  pidFile: string
  tool: (name: string) => RemoteTool
}

function fixture(mode: FakeMode): { app: Fixture; cleanup: () => Promise<void> } {
  const dir = mkdtempSync(join(tmpdir(), 'mcp-lifecycle-'))
  const pidFile = join(dir, 'child.pid')
  const db = openDb(':memory:')
  const ctx = {
    cfg: { version: 'test' },
    db,
    secrets: { kind: 'test', encrypt: (s: string) => s, decrypt: (s: string) => s },
  } as unknown as Ctx
  const id = 'fake'
  const cfg: McpServerConfig = {
    id, name: 'fake', transport: 'stdio', command: process.execPath,
    args: ['-e', fakeServer(mode, pidFile)], enabled: true, disabled: [],
  }
  db.prepare('INSERT INTO mcp_servers (id, data, secret, pos, created, updated) VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, JSON.stringify(cfg), '', 1, Date.now(), Date.now())
  const mcp = new ExternalMcp(ctx)
  const app: Fixture = {
    mcp, id, pidFile,
    tool: (name) => ({ server: id, serverName: 'fake', name, qualified: `mcp__fake__${name}`, description: '', inputSchema: { type: 'object', properties: {} } }),
  }
  return {
    app,
    cleanup: async () => {
      await mcp.closeAll()
      db.close()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}

function alive(pid: number): boolean {
  try { process.kill(pid, 0); return true } catch { return false }
}

async function waitFor(fn: () => boolean, ms: number, what: string): Promise<void> {
  const until = Date.now() + ms
  while (Date.now() < until) {
    if (fn()) return
    await new Promise((r) => setTimeout(r, 25))
  }
  throw new Error(`timed out waiting for ${what}`)
}

function childPid(pidFile: string): number | null {
  try { return Number(readFileSync(pidFile, 'utf8')) } catch { return null }
}

async function waitChild(pidFile: string): Promise<number> {
  await waitFor(() => childPid(pidFile) !== null, 5000, 'the fake MCP server to start')
  return childPid(pidFile)!
}

test('call works, and aborting a call rejects fast and kills the child', async (t) => {
  const { app, cleanup } = fixture('normal')
  t.after(cleanup)
  const tools = await app.mcp.tools()
  assert.deepEqual(tools.map((x) => x.name).sort(), ['echo', 'slow'])
  assert.equal((await app.mcp.call(app.tool('echo'), {})).text, 'pong')
  const pid = await waitChild(app.pidFile)

  const ctl = new AbortController()
  const started = Date.now()
  setTimeout(() => ctl.abort(), 100)
  await assert.rejects(app.mcp.call(app.tool('slow'), {}, ctl.signal), (e: Error) => e.name === 'AbortError')
  const elapsed = Date.now() - started
  // the SDK's default request timeout is 60s; the abort path must beat that by a lot
  assert.ok(elapsed < 3000, `abort took ${elapsed}ms`)
  await waitFor(() => !alive(pid), 3000, 'the aborted server process to exit')
  assert.equal(app.mcp.list()[0].status.connected, false)
})

test('disconnect cancels a connect that is still initializing and leaves no child', async (t) => {
  const { app, cleanup } = fixture('slow-init')
  t.after(cleanup)
  const connecting = app.mcp.test(app.id)
  const pid = await waitChild(app.pidFile)

  const started = Date.now()
  await app.mcp.disconnect(app.id)
  const elapsed = Date.now() - started
  assert.ok(elapsed < 3000, `disconnect waited ${elapsed}ms on a slow initialize`)
  const result = await connecting
  assert.equal(result.ok, false)
  await waitFor(() => !alive(pid), 3000, 'the cancelled server process to exit')
  assert.equal(app.mcp.list()[0].status.connected, false)
  // no half-built entries survive: the next ensure must start a fresh attempt rather than reuse one
  assert.equal((app.mcp as unknown as { live: Map<string, unknown> }).live.size, 0)
  assert.equal((app.mcp as unknown as { connecting: Map<string, unknown> }).connecting.size, 0)
})

test('aborting during a slow initialize cancels the connect instead of waiting for the SDK timeout', async (t) => {
  const { app, cleanup } = fixture('slow-init')
  t.after(cleanup)
  const ctl = new AbortController()
  const started = Date.now()
  const calling = app.mcp.call(app.tool('slow'), {}, ctl.signal)
  const pid = await waitChild(app.pidFile)
  setTimeout(() => ctl.abort(), 50)
  await assert.rejects(calling, (e: Error) => e.name === 'AbortError')
  const elapsed = Date.now() - started
  assert.ok(elapsed < 3000, `abort during initialize took ${elapsed}ms`)
  await waitFor(() => !alive(pid), 3000, 'the cancelled server process to exit')
  assert.equal(app.mcp.list()[0].status.connected, false)
  assert.equal((app.mcp as unknown as { live: Map<string, unknown> }).live.size, 0)
  assert.equal((app.mcp as unknown as { connecting: Map<string, unknown> }).connecting.size, 0)
})

test('closeAll waits for child process exit, even for a server that ignores SIGTERM', async (t) => {
  const { app, cleanup } = fixture('stubborn')
  t.after(cleanup)
  const tools = await app.mcp.tools()
  assert.equal(tools.length, 2)
  const pid = await waitChild(app.pidFile)
  assert.ok(alive(pid))

  const started = Date.now()
  await app.mcp.closeAll()
  const elapsed = Date.now() - started
  // stdin close gets 2s before SIGTERM, then another 2s before SIGKILL: an immediate resolve would be a lie
  assert.ok(elapsed >= 1900, `closeAll resolved after ${elapsed}ms without waiting`)
  await waitFor(() => !alive(pid), 3000, 'the stubborn server process to be killed')
  assert.equal(app.mcp.list()[0].status.connected, false)
  // already closed: a second shutdown is a cheap no-op
  await app.mcp.closeAll()
})

test('closeAll waits for a disconnect that was already in flight', async (t) => {
  const { app, cleanup } = fixture('stubborn')
  t.after(cleanup)
  await app.mcp.tools()
  const pid = await waitChild(app.pidFile)
  let settled = false
  const inFlight = app.mcp.disconnect(app.id).finally(() => { settled = true })
  // the live entry is gone at once, but the child is still being killed for another few seconds
  await waitFor(() => app.mcp.list()[0].status.connected === false, 1000, 'the live entry to be dropped')
  assert.ok(alive(pid))
  await app.mcp.closeAll()
  assert.equal(settled, true, 'closeAll must await the in-flight disconnect')
  await inFlight
})

test('a failed initialize closes the transport and records the error without a phantom connection', async (t) => {
  const { app, cleanup } = fixture('fail-init')
  t.after(cleanup)
  const result = await app.mcp.test(app.id)
  assert.equal(result.ok, false)
  assert.match(String(result.error), /initialize rejected|Connection closed/)
  const pid = await waitChild(app.pidFile)
  await waitFor(() => !alive(pid), 3000, 'the failed server process to exit')
  const status = app.mcp.list()[0].status
  assert.equal(status.connected, false)
  assert.ok(status.error, 'the failure is still reported in settings')
  assert.equal((app.mcp as unknown as { live: Map<string, unknown> }).live.size, 0)
  assert.equal((app.mcp as unknown as { connecting: Map<string, unknown> }).connecting.size, 0)
})
