import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Hono } from 'hono'

import type { Ctx } from './context'
import { openDb } from './db'
import { HttpError } from './http'
import { applyProjectChanges } from './projectChanges'
import { libraryRoutes } from './routes/library'

const node = (id: string, text = '') => ({ id, type: 'memo', position: { x: 0, y: 0 }, data: { name: id, text } })
const edge = (source: string, target: string) => ({ id: `e-${source}-${target}`, source, target })
const project = (nodes: unknown[], edges: unknown[] = []) => ({ name: 'Canvas', nodes, edges, viewport: { x: 0, y: 0, zoom: 1 } })

test('a patch adds, edits, removes and reorders without touching the rest', () => {
  const saved = project([node('a', 'one'), node('b'), node('c')], [edge('a', 'b')])
  const patched = applyProjectChanges(saved, {
    base: 1,
    nodes: [node('b', 'edited')],
    removed: ['c'],
    edges: [edge('b', 'a')],
    edgesRemoved: ['e-a-b'],
  })
  assert.deepEqual(patched.nodes.map((n: any) => [n.id, n.data.text]), [['a', 'one'], ['b', 'edited']])
  assert.deepEqual(patched.edges.map((e: any) => e.id), ['e-b-a'])
  assert.equal(patched.name, 'Canvas')

  const reordered = applyProjectChanges(saved, { base: 1, order: ['c', 'a', 'b'] })
  assert.deepEqual(reordered.nodes.map((n: any) => n.id), ['c', 'a', 'b'])
  // ids in the order that no longer exist are simply skipped
  const withGone = applyProjectChanges(saved, { base: 1, order: ['b', 'gone', 'a'] })
  assert.deepEqual(withGone.nodes.map((n: any) => n.id), ['b', 'a', 'c'])
})

test('a patch may rename the canvas and move the viewport on its own', () => {
  const patched = applyProjectChanges(project([node('a')]), { base: 2, name: 'Renamed', viewport: { x: 10, y: 20, zoom: 2 } })
  assert.equal(patched.name, 'Renamed')
  assert.deepEqual(patched.viewport, { x: 10, y: 20, zoom: 2 })
  assert.equal(patched.nodes.length, 1)
})

const jsonOf = async (res: Promise<Response> | Response): Promise<any> => (await res).json()

function mount(t: { after: (fn: () => void) => void }) {
  const dir = mkdtempSync(join(tmpdir(), 'changes-'))
  const db = openDb(join(dir, 'canvas-studio.db'))
  t.after(() => { db.close(); rmSync(dir, { recursive: true, force: true }) })
  const routes = new Hono()
  libraryRoutes(routes, { db, paths: { db: join(dir, 'canvas-studio.db') } } as Ctx)
  const app = new Hono()
  app.onError((err, c) => (err instanceof HttpError ? c.json({ error: err.message, ...err.extra }, err.status as 400) : c.json({ error: err.message }, 500)))
  app.route('/api', routes)
  const call = (path: string, method = 'GET', body?: unknown) => app.request(`/api${path}`, { method, headers: { 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
  return { app, call }
}

test('the changes route saves a patch from the right revision and refuses a stale one', async (t) => {
  const { call } = mount(t)
  const created: any = await jsonOf(call('/comfyreel/projects/p', 'PUT', { base: 0, project: project([node('a')]) }))
  assert.equal(created.rev, 1)

  const saved: any = await jsonOf(call('/comfyreel/projects/p/changes', 'POST', { base: 1, nodes: [node('b', 'two')] }))
  assert.equal(saved.rev, 2)
  const after: any = await jsonOf(call('/comfyreel/projects/p'))
  assert.deepEqual(after.nodes.map((n: any) => n.id), ['a', 'b'])

  const stale = await call('/comfyreel/projects/p/changes', 'POST', { base: 1, nodes: [node('c')] })
  assert.equal(stale.status, 409)

  const removed: any = await jsonOf(call('/comfyreel/projects/p/changes', 'POST', { base: 2, removed: ['a'] }))
  assert.equal(removed.rev, 3)
  const final: any = await jsonOf(call('/comfyreel/projects/p'))
  assert.deepEqual(final.nodes.map((n: any) => n.id), ['b'])
  assert.equal(final.rev, 3)
})
