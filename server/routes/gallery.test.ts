import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Hono } from 'hono'

import type { Ctx } from '../context'
import { openDb } from '../db'
import { localPathOf, readMedia } from '../files'
import { galleryRoutes } from './gallery'

const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3])
const JPG = Buffer.from([0xff, 0xd8, 0xff, 4, 5, 6])

function setup(t: { after: (fn: () => void) => void }) {
  const root = mkdtempSync(join(tmpdir(), 'gallery-'))
  const db = openDb(':memory:')
  t.after(() => { db.close(); rmSync(root, { recursive: true, force: true }) })
  const paths = { input: join(root, 'input'), cache: join(root, 'cache'), gallery: join(root, 'bundled') } as Ctx['paths']
  mkdirSync(join(paths.gallery, 'thumbs'), { recursive: true })
  writeFileSync(join(paths.gallery, 'thumbs', 'p1.jpg'), JPG)
  const ctx = { db, paths, origin: () => 'http://127.0.0.1:8189' } as Ctx
  const app = new Hono()
  galleryRoutes(app, ctx)
  return { app, ctx, paths }
}

const json = async (res: Response | Promise<Response>): Promise<any> => (await res).json()

test('a node holding a gallery picture can be read as a generation reference', async (t) => {
  const { ctx } = setup(t)
  t.mock.method(globalThis, 'fetch', async () => new Response(PNG))

  assert.equal(localPathOf(ctx, '/thumbs/p1.jpg').endsWith(join('bundled', 'thumbs', 'p1.jpg')), true)
  const original = await readMedia(ctx, '/img/p1.png')
  assert.deepEqual(original.data, PNG)
  assert.deepEqual((await readMedia(ctx, 'http://127.0.0.1:8189/thumbs/p1.jpg')).data, JPG)
  assert.throws(() => localPathOf(ctx, '/img/../secret.png'), /not a local media URL/)
})

test('importing copies the original into the app, or the shipped thumbnail when the original is out of reach', async (t) => {
  const { app, ctx, paths } = setup(t)
  let online = true
  t.mock.method(globalThis, 'fetch', async () => { if (!online) throw new Error('offline'); return new Response(PNG) })
  const post = (body: object) => json(app.request('/api/gallery/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }))

  const full = await post({ image: '/img/p1.png', thumb: '/thumbs/p1.jpg' })
  assert.deepEqual(full, { url: '/api/view?filename=img_p1.png&subfolder=gallery&type=input', original: true })
  assert.ok(existsSync(join(paths.input, 'gallery', 'img_p1.png')))

  online = false
  const thumb = await post({ image: '/img/p2.png', thumb: '/thumbs/p1.jpg' })
  assert.deepEqual(thumb, { url: '/api/view?filename=thumbs_p1.jpg&subfolder=gallery&type=input', original: false })
  assert.deepEqual((await readMedia({ ...ctx, paths: { ...paths, output: '', temp: '' } } as Ctx, thumb.url)).data, JPG)
})
