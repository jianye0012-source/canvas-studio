import assert from 'node:assert/strict'
import { createServer, type Server } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import type { Ctx } from './context'
import { openDb } from './db'
import { readMedia } from './files'
import { ffmpeg } from './media'
import { ChannelStore } from './channels/store'
import { TaskRunner } from './tasks/runner'

const ctx = { origin: () => 'http://127.0.0.1:8189', paths: {} } as Ctx

/** A server that accepts the request and never answers, or answers with `bytes` of data. */
async function serve(t: { after: (fn: () => void) => void }, handler: Parameters<typeof createServer>[1]): Promise<string> {
  const server: Server = createServer(handler)
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  t.after(() => { server.closeAllConnections(); server.close() })
  const address = server.address()
  return `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
}

test('a remote file that never answers fails instead of holding the task forever', async (t) => {
  const url = await serve(t, () => { /* no response */ })
  const started = Date.now()
  await assert.rejects(readMedia(ctx, `${url}/silent.png`, { timeoutMs: 200 }), /download failed/)
  const took = Date.now() - started
  assert.ok(took < 5000, `should give up quickly, took ${took}ms`)
})

test('a remote file larger than the cap is refused instead of filling memory', async (t) => {
  const url = await serve(t, (_req, res) => { res.writeHead(200, { 'content-type': 'image/png' }); res.end(Buffer.alloc(2 * 1024 * 1024)) })
  await assert.rejects(readMedia(ctx, `${url}/big.png`, { maxBytes: 1024 * 1024 }), /larger than/)
})

test('a cancelled task does not start one more ffmpeg', async () => {
  const ctl = new AbortController()
  ctl.abort()
  const started = Date.now()
  await assert.rejects(ffmpeg(['-version'], { signal: ctl.signal }), /已取消/)
  assert.ok(Date.now() - started < 1000)
})

test('a stopped runner refuses new tasks', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'runner-'))
  const db = openDb(join(dir, 'canvas-studio.db'))
  t.after(() => { db.close(); rmSync(dir, { recursive: true, force: true }) })
  const runner = new TaskRunner({ ...ctx, db } as Ctx, new ChannelStore({ ...ctx, db } as Ctx))
  t.after(() => runner.stop())
  runner.stop()
  assert.throws(() => runner.submit({ kind: 'media', params: {} }), /服务正在关闭/)
})
