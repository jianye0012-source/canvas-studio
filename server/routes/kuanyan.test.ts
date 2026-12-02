import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Hono } from 'hono'

import type { Ctx } from '../context'
import { openDb } from '../db'
import { localPathOf } from '../files'
import { kuanyanRoutes } from './kuanyan'

const json = async (res: Response | Promise<Response>): Promise<any> => (await res).json()

const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0])

function setup(t: { after: (fn: () => void) => void }) {
  const db = openDb(':memory:')
  const input = mkdtempSync(join(tmpdir(), 'kuanyan-'))
  t.after(() => { db.close(); rmSync(input, { recursive: true, force: true }) })
  const app = new Hono()
  kuanyanRoutes(app, { db, paths: { input } as Ctx['paths'] })
  return { app, input }
}

test('lists only search groups supported by enabled brands while keeping importable records', async (t) => {
  const { app } = setup(t)
  const groups = ['女装', '小童', '大童']
  const records = [{ id: 'product-1', kind: 'product', title: '吊带' }]
  const brands = [
    { id: 'a', enabled: true, groups: ['大童', '女装'] },
    { id: 'b', enabled: false, groups: ['小童'] },
  ]
  t.mock.method(globalThis, 'fetch', async (url: string) => (String(url).includes('image-download') ? new Response('no', { status: 404 }) : Response.json({ brands, groups, records, seasons: ['27SS'] })))

  const body = await json(app.request('/api/kuanyan/records'))
  assert.equal(body.online, true)
  assert.deepEqual(body.groups, ['女装', '大童'])
  assert.deepEqual(body.seasons, ['27SS'])
  assert.deepEqual(body.records.map((r: { id: string }) => r.id), ['product-1'])

  brands[0].enabled = false
  const disabled = await json(app.request('/api/kuanyan/records'))
  assert.deepEqual(disabled.groups, [])
  assert.deepEqual(disabled.records.map((r: { id: string }) => r.id), ['product-1'])
})

test('keeps every search and its pictures after 款研 goes offline', async (t) => {
  const { app, input } = setup(t)
  const state = {
    groups: ['女装'],
    seasons: ['27SS'],
    brands: [{ id: 'a', enabled: true, groups: ['女装'] }],
    records: [
      { id: 'task-1', kind: 'task', title: '吊带', group: '女装', season: '27SS', status: 'completed', createdAt: '2026-11-30T08:00:00Z', resultIds: ['product-1'] },
      { id: 'product-1', kind: 'product', title: 'Cami', brand: 'A', group: '女装', season: '27SS' },
    ],
  }
  let offline = false
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (offline) throw new Error('connect ECONNREFUSED')
    return String(url).includes('image-download') ? new Response(PNG) : Response.json(state)
  })

  await app.request('/api/kuanyan/records')
  const persisted = await json(app.request('/api/kuanyan/persist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: ['product-1'] }) }))
  assert.match(persisted.items[0].image, /^\/api\/view\?filename=product-1\.png&subfolder=kuanyan&type=input$/)
  assert.ok(existsSync(join(input, 'kuanyan', 'product-1.png')))

  state.records = [
    { id: 'task-2', kind: 'task', title: '连衣裙', group: '女装', season: '27SS', status: 'completed', createdAt: '2026-12-01T08:00:00Z', resultIds: [] },
  ]
  await app.request('/api/kuanyan/records')

  offline = true
  const body = await json(app.request('/api/kuanyan/records'))
  assert.equal(body.online, false)
  assert.deepEqual(body.searches.map((s: { query: string }) => s.query), ['连衣裙', '吊带'])
  assert.deepEqual(body.searches[1].itemIds, ['product-1'])
  assert.equal(body.records[0].image, persisted.items[0].image)
})

test('a canvas node made before the picture was saved still finds it', async (t) => {
  const { app, input } = setup(t)
  t.mock.method(globalThis, 'fetch', async (url: string) => (String(url).includes('image-download')
    ? new Response(PNG)
    : Response.json({ groups: ['女装'], seasons: ['27SS'], brands: [{ id: 'a', enabled: true, groups: ['女装'] }], records: [{ id: 'product-1', kind: 'product', title: 'Cami' }] })))
  const ctx = { paths: { input } } as Ctx

  assert.throws(() => localPathOf(ctx, '/api/kuanyan/image?id=product-1'), /not a local media URL/)
  await app.request('/api/kuanyan/records')
  await app.request('/api/kuanyan/persist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: ['product-1'] }) })
  assert.equal(localPathOf(ctx, '/api/kuanyan/image?id=product-1'), join(input, 'kuanyan', 'product-1.png'))
  assert.throws(() => localPathOf(ctx, '/api/kuanyan/image?id=../secret'), /not a local media URL/)
})
