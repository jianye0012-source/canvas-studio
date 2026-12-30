import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Hono } from 'hono'

import type { Ctx } from './context'
import { workspacePath } from './files'
import { cleanType, localGuard, originAllowed, safeProject } from './guard'

const workspace = (t: { after: (fn: () => void) => void }) => {
  const dir = mkdtempSync(join(tmpdir(), 'canvas-security-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  mkdirSync(join(dir, 'workspace', 'canvas-1'), { recursive: true })
  writeFileSync(join(dir, 'workspace', 'canvas-1', 'notes.md'), 'inside')
  writeFileSync(join(dir, 'secret.db'), 'outside')
  return { ctx: { paths: { data: dir } } as Ctx, dir }
}

test('a project name cannot walk out of its folder', () => {
  assert.equal(safeProject('5a415e691d3e621cefcac639'), '5a415e691d3e621cefcac639')
  assert.equal(safeProject(''), 'default')
  assert.equal(safeProject(undefined), 'default')
  for (const bad of ['..', '../..', 'a/b', 'a\\b', '.', 'a b', 'a.b', 'a\0b']) assert.equal(safeProject(bad), null, bad)
})

test('a project workspace stays under the data folder', (t) => {
  const { ctx } = workspace(t)
  assert.equal(workspacePath(ctx, 'canvas-1', 'notes.md'), join(ctx.paths.data, 'workspace', 'canvas-1', 'notes.md'))
  assert.equal(workspacePath(ctx, 'canvas-1', '..', '..', 'secret.db'), null)
  assert.equal(workspacePath(ctx, '..', 'secret.db'), null)
  assert.equal(workspacePath(ctx, '', 'secret.db'), join(ctx.paths.data, 'workspace', 'default', 'secret.db'))
})

test('only this app and only JSON or multipart body types get through', async () => {
  const app = new Hono()
  app.use('*', localGuard())
  app.get('/', (c) => c.json({ project: c.req.query('project') ?? null }))
  app.post('/', (c) => c.json({ ok: true }))

  const call = (path: string, init?: RequestInit) => app.request(path, init)

  assert.equal((await call('/?project=canvas-1', { headers: { origin: 'http://127.0.0.1:8189', host: '127.0.0.1:8189' } })).status, 200)
  assert.equal((await call('/', { headers: { origin: 'https://evil.example' } })).status, 403)
  // the userinfo trick: the string starts with the app origin but the real host is evil.example
  assert.equal((await call('/', { headers: { origin: 'http://127.0.0.1:8189@evil.example' } })).status, 403)
  assert.equal((await call('/?project=..')).status, 400)
  assert.equal((await call('/?project=a%2Fb')).status, 400)

  assert.equal((await call('/', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{}' })).status, 415)
  assert.equal((await call('/', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 200)
  const form = new FormData()
  form.append('image', new Blob(['x']), 'x.png')
  assert.equal((await call('/', { method: 'POST', body: form })).status, 200)
  // a POST with no body at all is still fine (/cancel and friends)
  assert.equal((await call('/', { method: 'POST' })).status, 200)
})

test('origin and content type helpers agree with the middleware', () => {
  assert.equal(originAllowed(undefined, '127.0.0.1:8189'), true)
  assert.equal(originAllowed('http://127.0.0.1:8189', '127.0.0.1:8189'), true)
  assert.equal(originAllowed('http://127.0.0.1:8189', '127.0.0.1:9999'), false)
  assert.equal(originAllowed('null', '127.0.0.1:8189'), false)
  assert.equal(cleanType('application/json; charset=utf-8'), true)
  assert.equal(cleanType('multipart/form-data; boundary=x'), true)
  assert.equal(cleanType('application/x-www-form-urlencoded'), false)
  assert.equal(cleanType(undefined), false)
})

test('an upload must declare its size, and cloud metadata endpoints are refused', async () => {
  const { uploadLength, assertEndpoint } = await import('./guard')
  assert.throws(() => uploadLength(undefined), /Content-Length/)
  assert.throws(() => uploadLength('0'), /Content-Length/)
  assert.throws(() => uploadLength(String(3 * 1024 ** 3)), /larger than/)
  assert.equal(uploadLength('1024'), 1024)

  assert.throws(() => assertEndpoint('ftp://example.com'), /http/)
  assert.throws(() => assertEndpoint('not a url'), /合法 URL/)
  assert.throws(() => assertEndpoint('http://169.254.169.254/latest/meta-data'), /云元数据/)
  assert.throws(() => assertEndpoint('http://[::ffff:169.254.169.254]/'), /云元数据/)
  assert.throws(() => assertEndpoint('http://metadata.google.internal/'), /云元数据/)
  assert.throws(() => assertEndpoint('http://100.100.100.200/latest/meta-data'), /云元数据/)
  // the point of a custom channel: local and intranet model servers stay reachable
  assert.doesNotThrow(() => assertEndpoint('http://127.0.0.1:11434/v1'))
  assert.doesNotThrow(() => assertEndpoint('http://192.168.1.20:8000/v1'))
  assert.doesNotThrow(() => assertEndpoint('https://api.openai.com/v1'))
})
