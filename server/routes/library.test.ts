import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { Hono } from 'hono'

import type { Ctx } from '../context'
import { openDb, type Db } from '../db'
import { HttpError } from '../http'
import { libraryRoutes } from './library'

const json = async (res: Response | Promise<Response>): Promise<any> => (await res).json()

function setup(t: { after: (fn: () => void) => void }, seed?: (db: Db) => void) {
  const dir = mkdtempSync(join(tmpdir(), 'library-'))
  const file = join(dir, 'canvas-studio.db')
  const db = openDb(file)
  t.after(() => { db.close(); rmSync(dir, { recursive: true, force: true }) })
  seed?.(db)
  const app = mount(db, file)
  return { app, db, dir, file }
}

/** The canvas reaches its routes under /api, which the full app strips; mount the routes the same way. */
function mount(db: Db, file: string) {
  const routes = new Hono()
  libraryRoutes(routes, { db, paths: { db: file } } as Ctx)
  const app = new Hono()
  app.onError((err, c) => {
    if (err instanceof HttpError) return c.json({ error: err.message, ...err.extra }, err.status as 400)
    return c.json({ error: err.message }, 500)
  })
  app.route('/api', routes)
  return app
}

const call = (app: Hono, path: string, method = 'GET', body?: unknown) => app.request(`/api${path}`, body === undefined
  ? { method }
  : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

const folder = (f: any) => ({ id: f.id, name: f.name, root: f.root, parent: f.parent, cover: f.cover })
const bare = (f: any) => {
  assert.equal(typeof f.created, 'number')
  return folder(f)
}

const addFolder = async (app: Hono, body: object) => json(await call(app, '/comfyreel/folders', 'POST', body))
const folders = async (app: Hono, scope: string) => (await json(await call(app, `/comfyreel/folders?scope=${scope}`))).folders
const items = async (app: Hono, kind: string) => (await json(await call(app, `/comfyreel/${kind}`))).items
const patch = (app: Hono, path: string, body: object) => call(app, path, 'PATCH', body)

// ------------------------------------------------------------------ folders

test('folders are listed in the order they were made, apart by library, with roots only on top of the subjects one', async (t) => {
  const { app } = setup(t)
  const heroes = await addFolder(app, { scope: 'subjects', name: 'Heroes', root: 'character' })
  const foxes = await addFolder(app, { scope: 'subjects', name: 'Foxes', parent: heroes.id, root: 'ignored' })
  const loose = await addFolder(app, { scope: 'subjects', name: 'Loose' })
  const shots = await addFolder(app, { scope: 'assets', name: 'Shots', root: 'character' })
  await addFolder(app, { scope: 'assets', name: 'Wide', parent: shots.id })

  const subjects = (await folders(app, 'subjects')).map(bare)
  assert.deepEqual(subjects, [
    { id: heroes.id, name: 'Heroes', root: 'character', parent: null, cover: null },
    { id: foxes.id, name: 'Foxes', root: null, parent: heroes.id, cover: null },
    { id: loose.id, name: 'Loose', root: null, parent: null, cover: null },
  ])
  const made = (await folders(app, 'assets')).map(bare)
  assert.deepEqual(made, [
    { id: shots.id, name: 'Shots', root: null, parent: null, cover: null },
    { id: made[1].id, name: 'Wide', root: null, parent: shots.id, cover: null },
  ])
})

test('a folder is renamed, moved and given an icon, but never into itself or another library', async (t) => {
  const { app } = setup(t)
  const heroes = await addFolder(app, { scope: 'subjects', name: 'Heroes', root: 'character' })
  const foxes = await addFolder(app, { scope: 'subjects', name: 'Foxes', parent: heroes.id })
  const kits = await addFolder(app, { scope: 'subjects', name: 'Kits', parent: foxes.id })
  const shots = await addFolder(app, { scope: 'assets', name: 'Shots' })

  assert.equal((await json(await patch(app, `/comfyreel/folders/${foxes.id}`, { name: 'Fennecs' }))).name, 'Fennecs')
  assert.equal((await patch(app, `/comfyreel/folders/${heroes.id}`, { parent: kits.id })).status, 400)
  assert.equal((await patch(app, `/comfyreel/folders/${heroes.id}`, { parent: heroes.id })).status, 400)
  assert.equal((await patch(app, `/comfyreel/folders/${heroes.id}`, { parent: shots.id })).status, 400)
  assert.equal((await patch(app, `/comfyreel/folders/${kits.id}`, { parent: 'nope' })).status, 404)
  assert.deepEqual(bare(await json(await patch(app, `/comfyreel/folders/${kits.id}`, { root: 'scene', parent: null }))), {
    id: kits.id, name: 'Kits', root: 'scene', parent: null, cover: null,
  })
  assert.equal((await json(await patch(app, `/comfyreel/folders/${kits.id}`, { parent: heroes.id }))).root, null)

  assert.equal((await json(await patch(app, `/comfyreel/folders/${foxes.id}`, { cover: 'popcorn' }))).cover, 'popcorn')
  assert.equal((await folders(app, 'assets'))[0].cover, null)
  assert.equal((await json(await patch(app, `/comfyreel/folders/${foxes.id}`, { cover: null }))).cover, null)
  assert.equal((await patch(app, `/comfyreel/folders/${foxes.id}`, { cover: 3 })).status, 400)
  assert.equal((await patch(app, '/comfyreel/folders/nope', { name: 'x' })).status, 404)
  assert.equal((await patch(app, '/comfyreel/folders/nope', { cover: 'cloud' })).status, 404)
  assert.equal((await call(app, '/comfyreel/folders/nope', 'DELETE')).status, 200)
})

test('bad folder requests are rejected', async (t) => {
  const { app } = setup(t)
  assert.equal((await call(app, '/comfyreel/folders')).status, 400)
  assert.equal((await call(app, '/comfyreel/folders?scope=nothing')).status, 400)
  assert.equal((await call(app, '/comfyreel/folders', 'POST', { scope: 'subjects' })).status, 400)
  assert.equal((await call(app, '/comfyreel/folders', 'POST', { scope: 'subjects', name: 3 })).status, 400)
  assert.equal((await call(app, '/comfyreel/folders', 'POST', { scope: 'subjects', name: 'x', parent: 3 })).status, 400)
  assert.equal((await call(app, '/comfyreel/folders', 'POST', { scope: 'subjects', name: 'x', root: '' })).status, 400)
  assert.equal((await call(app, '/comfyreel/folders', 'POST', { scope: 'subjects', name: 'x', parent: 'nope' })).status, 404)
})

test('deleting a subject folder moves the folders and subjects it holds up', async (t) => {
  const { app } = setup(t)
  const heroes = await addFolder(app, { scope: 'subjects', name: 'Heroes', root: 'character' })
  const foxes = await addFolder(app, { scope: 'subjects', name: 'Foxes', parent: heroes.id })
  const kits = await addFolder(app, { scope: 'subjects', name: 'Kits', parent: foxes.id })
  await call(app, '/comfyreel/subjects', 'POST', { items: [
    { id: 'a', name: 'A', kind: 'scene', folder: heroes.id },
    { id: 'b', name: 'B', kind: 'prop', folder: foxes.id },
    { id: 'c', name: 'C', kind: 'prop' },
  ] })

  assert.equal((await call(app, `/comfyreel/folders/${foxes.id}`, 'DELETE')).status, 200)
  assert.deepEqual((await folders(app, 'subjects')).map((f: any) => [f.id, f.parent]), [[heroes.id, null], [kits.id, heroes.id]])
  assert.deepEqual((await items(app, 'subjects'))[1], { id: 'b', name: 'B', kind: 'prop', folder: heroes.id })

  await call(app, `/comfyreel/folders/${heroes.id}`, 'DELETE')
  assert.deepEqual((await folders(app, 'subjects')).map(bare), [{ id: kits.id, name: 'Kits', root: 'character', parent: null, cover: null }])
  const subjects = Object.fromEntries((await items(app, 'subjects')).map((s: any) => [s.id, s]))
  assert.deepEqual(subjects.a, { id: 'a', name: 'A', kind: 'character' })
  assert.deepEqual(subjects.b, { id: 'b', name: 'B', kind: 'character' })
  assert.deepEqual(subjects.c, { id: 'c', name: 'C', kind: 'prop' })
})

test('deleting an asset folder takes its folders and assets with it', async (t) => {
  const { app } = setup(t)
  const shots = await addFolder(app, { scope: 'assets', name: 'Shots' })
  const wide = await addFolder(app, { scope: 'assets', name: 'Wide', parent: shots.id })
  const close = await addFolder(app, { scope: 'assets', name: 'Close', parent: wide.id })
  const other = await addFolder(app, { scope: 'assets', name: 'Other' })
  await call(app, '/comfyreel/media-assets', 'POST', { items: [
    { id: 'a', name: 'A', folder: close.id },
    { id: 'b', name: 'B', folder: shots.id },
    { id: 'c', name: 'C', folder: other.id },
    { id: 'd', name: 'D' },
  ] })

  assert.equal((await call(app, `/comfyreel/folders/${shots.id}`, 'DELETE')).status, 200)
  assert.deepEqual((await folders(app, 'assets')).map((f: any) => f.id), [other.id])
  assert.deepEqual((await items(app, 'media-assets')).map((a: any) => a.id), ['c', 'd'])
})

// ------------------------------------------------------------------ uploads

test('uploads are listed newest first, an upload again moves up, and deleting drops one project only', async (t) => {
  const { app } = setup(t)
  const u = (src: string, project = 'p1', kind = 'image') => ({ src, kind, name: src.replace(/^\//, ''), project, created: 1 })
  assert.deepEqual((await json(await call(app, '/comfyreel/uploads', 'POST', { items: [u('/a.png'), u('/b.mp4', 'p1', 'video')] }))).entries.map((e: any) => [e.src, e.project]), [['/b.mp4', 'p1'], ['/a.png', 'p1']])
  assert.deepEqual((await json(await call(app, '/comfyreel/uploads', 'POST', { items: [u('/a.png'), u('/a.png', 'p2')] }))).entries.map((e: any) => [e.src, e.project]), [['/a.png', 'p2'], ['/a.png', 'p1'], ['/b.mp4', 'p1']])

  const listed = (await json(await call(app, '/comfyreel/uploads'))).entries
  assert.deepEqual(listed.at(-1), u('/b.mp4', 'p1', 'video'))
  const removed = await json(await call(app, '/comfyreel/uploads', 'DELETE', { items: [{ src: '/a.png', project: 'p1' }, { src: '/b.mp4', project: 'p1' }] }))
  assert.deepEqual(removed.entries.map((e: any) => [e.src, e.project]), [['/a.png', 'p2']])
})

test('uploads keep the newest 3000', async (t) => {
  const { app } = setup(t)
  const picked = Array.from({ length: 3005 }, (_, n) => ({ src: `/${n}.png`, kind: 'image', name: `${n}.png`, project: 'p1', created: n }))
  const entries = (await json(await call(app, '/comfyreel/uploads', 'POST', { items: picked }))).entries
  assert.equal(entries.length, 3000)
  assert.deepEqual([entries[0].src, entries.at(-1).src], ['/3004.png', '/5.png'])
})

test('bad upload bodies are rejected', async (t) => {
  const { app } = setup(t)
  assert.equal((await call(app, '/comfyreel/uploads', 'POST', { items: [{ src: '/a.png', kind: 'text', created: 1 }] })).status, 400)
  assert.equal((await call(app, '/comfyreel/uploads', 'POST', { items: [{ src: '', kind: 'image', created: 1 }] })).status, 400)
  assert.equal((await call(app, '/comfyreel/uploads', 'POST', { items: [{ src: '/a.png', kind: 'image', created: '1' }] })).status, 400)
  assert.equal((await call(app, '/comfyreel/uploads', 'POST', { items: 'x' })).status, 400)
  assert.equal((await call(app, '/comfyreel/uploads', 'DELETE', { items: [{ project: 'p1' }] })).status, 400)
})

// ------------------------------------------------------------------ media assets

test('a media asset keeps its folder in a column, the rest in the JSON', async (t) => {
  const { app, db } = setup(t)
  const asset = { id: 'm1', name: 'Fox', type: 'other', tags: ['character'], items: [{ type: 'image', data: { name: 'Fox' }, addedAt: 5 }], created: 5 }
  assert.equal((await call(app, '/comfyreel/media-assets', 'POST', { items: [{ ...asset, folder: 'f1' }, { id: 'm2', name: 'Loose', items: [] }] })).status, 200)
  assert.deepEqual(await items(app, 'media-assets'), [{ ...asset, folder: 'f1' }, { id: 'm2', name: 'Loose', items: [] }])

  const row = db.prepare("SELECT data, folder FROM items WHERE kind = 'media-assets' AND id = 'm1'").get() as { data: string; folder: string | null }
  assert.equal(row.folder, 'f1')
  assert.equal('folder' in JSON.parse(row.data), false)

  await call(app, '/comfyreel/media-assets', 'POST', { items: [{ id: 'm1', name: 'Fox', type: 'other' }] })
  assert.deepEqual((await items(app, 'media-assets'))[0], { id: 'm1', name: 'Fox', type: 'other' })
  assert.equal((await call(app, `/comfyreel/media-assets/${'m2'}`, 'DELETE')).status, 200)
  assert.deepEqual((await items(app, 'media-assets')).map((a: any) => a.id), ['m1'])
  assert.equal((await call(app, '/comfyreel/media-assets', 'POST', { items: [{ id: 'm3', name: 'M', folder: 3 }] })).status, 400)
})

// ------------------------------------------------------------------ subjects -> media assets

const FOLDERS = { character: '角色', scene: '场景', prop: '物品', effect: '特效', other: '其它' }
const TAGS = { character: '角色', scene: '场景', prop: '物品', style: '风格', audio: '音效', other: '其它' }

function folderPaths(rows: any[]) {
  const byId = new Map(rows.map((f) => [f.id, f]))
  const path = (id: string): string => {
    const f: any = byId.get(id)
    return f ? (f.parent ? `${path(f.parent)}/` : '') + f.name : ''
  }
  const ids = new Map(rows.map((f) => [path(f.id), f.id]))
  return { path, id: (name: string) => ids.get(name)! }
}

test('subjects that are not characters become media assets once, with their folders rebuilt', async (t) => {
  const { app, file } = setup(t)
  const heroes = await addFolder(app, { scope: 'subjects', name: 'Heroes', root: 'character' })
  const foxes = await addFolder(app, { scope: 'subjects', name: 'Foxes', parent: heroes.id })
  const kits = await addFolder(app, { scope: 'subjects', name: 'Kits', parent: foxes.id })
  const sets = await addFolder(app, { scope: 'subjects', name: 'Sets', root: 'scene' })
  const loose = await addFolder(app, { scope: 'subjects', name: 'Loose' })
  const inner = await addFolder(app, { scope: 'subjects', name: 'Inner', parent: loose.id })
  await addFolder(app, { scope: 'subjects', name: 'Empty', root: 'prop' })
  const scenes = await addFolder(app, { scope: 'assets', name: '场景' })
  await call(app, '/comfyreel/prefs/media-asset-tags', 'PUT', { value: ['night'] })
  await call(app, '/comfyreel/subjects', 'POST', { items: [
    { id: 'c1', name: 'Fox', kind: 'character', image: '/fox.png', folder: kits.id, tags: ['hero'], created: 1 },
    { id: 's1', name: 'Street', kind: 'scene', image: '/street.png', description: 'wet street', tags: ['night', '场景', 'scene'], created: 2 },
    { id: 'p1', name: 'Lamp', kind: 'prop', image: '/lamp.png', video: '/lamp.mp4', angles: ['/l2.png', '/l3.png'], description: 'a lamp', folder: kits.id, tags: ['warm'], created: 3 },
    { id: 'e1', name: 'Spark', kind: 'effect', image: '/spark.png', created: 4 },
    { id: 'o1', name: 'Map', kind: 'other', image: '/map.png', folder: inner.id, tags: ['warm', 'old'], created: 5 },
    { id: 'n1', name: 'Note', kind: 'none', image: '/note.png', created: 6 },
    { id: 'x1', name: 'Hall', kind: 'scene', image: '/hall.png', folder: sets.id, created: 7 },
  ] })

  assert.equal((await json(await call(app, '/comfyreel/media-assets/import-subjects', 'POST', { folders: FOLDERS, tags: TAGS }))).moved, 6)
  assert.deepEqual((await items(app, 'subjects')).map((s: any) => s.id), ['c1'])

  const rebuilt = folderPaths(await folders(app, 'assets'))
  assert.equal(rebuilt.id('场景'), scenes.id)
  assert.deepEqual(new Set((await folders(app, 'assets')).map((f: any) => rebuilt.path(f.id))),
    new Set(['场景', '场景/Sets', '特效', '角色', '角色/Heroes', '角色/Heroes/Foxes', '其它', '其它/Loose', '其它/Loose/Inner']))

  const assets = Object.fromEntries((await items(app, 'media-assets')).map((a: any) => [a.id, a]))
  assert.deepEqual((await items(app, 'media-assets')).map((a: any) => a.id), ['s1', 'p1', 'e1', 'o1', 'n1', 'x1'])
  const addedAt = assets.p1.items[0].addedAt
  assert.equal(typeof addedAt, 'number')
  assert.deepEqual(assets.p1, {
    id: 'p1', name: 'Lamp', type: 'prop', cover: '/lamp.png', tags: ['warm'], created: 3, folder: rebuilt.id('角色/Heroes/Foxes'),
    items: [
      { type: 'video', data: { name: 'Lamp', prompt: 'a lamp', outputs: ['/lamp.mp4'] }, addedAt },
      { type: 'image', data: { name: 'Lamp 2', outputs: ['/l2.png'] }, addedAt },
      { type: 'image', data: { name: 'Lamp 3', outputs: ['/l3.png'] }, addedAt },
    ],
  })
  assert.equal(assets.s1.type, 'scene')
  assert.deepEqual(assets.s1.tags, ['night', 'scene'])
  assert.equal(assets.s1.folder, scenes.id)
  assert.deepEqual([assets.e1.type, assets.e1.folder], ['other', rebuilt.id('特效')])
  assert.deepEqual([assets.o1.type, assets.o1.folder, assets.o1.tags], ['other', rebuilt.id('其它/Loose/Inner'), ['warm', 'old']])
  assert.equal('folder' in assets.n1, false)
  assert.equal('tags' in assets.n1, false)
  assert.equal(assets.x1.folder, rebuilt.id('场景/Sets'))
  assert.equal((await folders(app, 'subjects')).map((f: any) => f.name).join(), 'Heroes,Foxes,Kits,Sets,Loose,Inner,Empty')
  assert.deepEqual((await json(await call(app, '/comfyreel/prefs/media-asset-tags'))).value, ['night', 'warm', 'old'])
  assert.equal((await json(await call(app, '/comfyreel/prefs/subjects-to-assets'))).value, true)

  const copy = new DatabaseSync(`${file}.before-assets`)
  assert.equal((copy.prepare("SELECT COUNT(*) AS n FROM items WHERE kind = 'subjects'").get() as { n: number }).n, 7)
  assert.equal((copy.prepare("SELECT COUNT(*) AS n FROM items WHERE kind = 'media-assets'").get() as { n: number }).n, 0)
  copy.close()

  await call(app, '/comfyreel/subjects', 'POST', { items: [{ id: 's2', name: 'Later', kind: 'scene', image: '/later.png', created: 9 }] })
  assert.equal((await json(await call(app, '/comfyreel/media-assets/import-subjects', 'POST', { folders: FOLDERS, tags: TAGS }))).moved, 0)
  assert.deepEqual((await items(app, 'subjects')).map((s: any) => s.id), ['s2', 'c1'])
  assert.equal((await items(app, 'media-assets')).length, 6)

  await call(app, '/comfyreel/prefs/subjects-to-assets', 'PUT', { value: null })
  assert.equal((await json(await call(app, '/comfyreel/media-assets/import-subjects', 'POST', { folders: FOLDERS, tags: TAGS }))).moved, 1)
  assert.deepEqual((await items(app, 'media-assets'))[0].id, 's2')
  assert.equal((await items(app, 'media-assets')).length, 7)
})

test('a user with nothing to move gets no copy, and bad import bodies are rejected', async (t) => {
  const { app, file } = setup(t)
  await addFolder(app, { scope: 'subjects', name: 'Heroes', root: 'character' })
  await call(app, '/comfyreel/subjects', 'POST', { items: [{ id: 'c1', name: 'Fox', kind: 'character', image: '/fox.png', created: 1 }] })
  assert.equal((await json(await call(app, '/comfyreel/media-assets/import-subjects', 'POST', { folders: FOLDERS, tags: TAGS }))).moved, 0)
  assert.equal(existsSync(`${file}.before-assets`), false)
  assert.deepEqual((await items(app, 'subjects')).map((s: any) => s.id), ['c1'])
  assert.deepEqual(await items(app, 'media-assets'), [])

  assert.equal((await call(app, '/comfyreel/media-assets/import-subjects', 'POST', { folders: FOLDERS })).status, 400)
  assert.equal((await call(app, '/comfyreel/media-assets/import-subjects', 'POST', { folders: { scene: 3 }, tags: TAGS })).status, 400)
})

test('an old folder without a root gives a non-character subject its kind root', async (t) => {
  const { app } = setup(t, (db) => {
    db.prepare("INSERT INTO items (kind, id, pos, data, created, updated) VALUES ('asset-folders', 'sets', 1, ?, 5, 6)")
      .run(JSON.stringify({ id: 'sets', name: 'Sets' }))
    db.prepare("INSERT INTO items (kind, id, pos, data, created, updated) VALUES ('subjects', 's1', 2, ?, 7, 8)")
      .run(JSON.stringify({ id: 's1', name: 'Hall', kind: 'scene', image: '/hall.png', folder: 'sets' }))
  })

  assert.equal((await json(await call(app, '/comfyreel/media-assets/import-subjects', 'POST', { folders: FOLDERS, tags: TAGS }))).moved, 1)
  const rebuilt = folderPaths(await folders(app, 'assets'))
  assert.equal(rebuilt.path((await items(app, 'media-assets'))[0].folder), '场景/Sets')
})

test('imported folders and assets number their positions apart', async (t) => {
  const { app, db } = setup(t, (db) => {
    db.prepare("INSERT INTO folders (id, scope, root, parent, name, pos, created, updated) VALUES ('top', 'assets', NULL, NULL, 'Misc', 50, 1, 1)").run()
    const old = { id: 'old', name: 'Old', type: 'scene', items: [], created: 1 }
    db.prepare("INSERT INTO items (kind, id, pos, data, created, updated, folder) VALUES ('media-assets', 'old', 100, ?, 1, 1, 'top')").run(JSON.stringify(old))
    db.prepare("INSERT INTO items (kind, id, pos, data, created, updated) VALUES ('subjects', 's1', 1, ?, 2, 2)")
      .run(JSON.stringify({ id: 's1', name: 'Hall', kind: 'scene', image: '/hall.png', created: 2 }))
  })

  await call(app, '/comfyreel/media-assets/import-subjects', 'POST', { folders: FOLDERS, tags: TAGS })
  const made = db.prepare("SELECT pos FROM folders WHERE name = '场景'").get() as { pos: number }
  const asset = db.prepare("SELECT pos FROM items WHERE kind = 'media-assets' AND id = 's1'").get() as { pos: number }
  // new folders continue the folder counter (max 50) and new assets the asset counter (max 100), never one shared one
  assert.equal(made.pos, 51)
  assert.equal(asset.pos, 101)
})

// ------------------------------------------------------------------ old data and old databases

test('the old asset-tags list is merged into the media asset tags once', async (t) => {
  const { app, db, file } = setup(t, (db) => {
    const pref = db.prepare('INSERT INTO prefs (key, data, updated) VALUES (?, ?, 1)')
    pref.run('asset-tags', JSON.stringify(['oldtag']))
    pref.run('media-asset-tags', JSON.stringify(['warm']))
  })
  assert.deepEqual((await json(await call(app, '/comfyreel/prefs/media-asset-tags'))).value, ['oldtag', 'warm'])

  // the marker makes it once only: a later start does not merge the old list again
  await call(app, '/comfyreel/prefs/media-asset-tags', 'PUT', { value: ['warm'] })
  const again = mount(db, file)
  assert.deepEqual((await json(await call(again, '/comfyreel/prefs/media-asset-tags'))).value, ['warm'])
})

test('folders kept in the old asset-folders collection move into the folder table once', async (t) => {
  const legacy = [
    { id: 'kits', name: 'Kits', parent: 'foxes' },
    { id: 'foxes', name: 'Foxes', parent: 'character' },
    { id: 'loose', name: 'Loose' },
  ]
  const { app, db, file } = setup(t, (db) => {
    const add = db.prepare("INSERT INTO items (kind, id, pos, data, created, updated) VALUES ('asset-folders', ?, ?, ?, 5, 6)")
    legacy.forEach((f, n) => add.run(f.id, n + 1, JSON.stringify(f)))
    db.prepare("INSERT INTO items (kind, id, pos, data, created, updated) VALUES ('subjects', 'a', 1, ?, 5, 6)")
      .run(JSON.stringify({ id: 'a', name: 'A', kind: 'character', folder: 'kits' }))
  })

  assert.deepEqual((await folders(app, 'subjects')).map(bare), [
    { id: 'kits', name: 'Kits', root: null, parent: 'foxes', cover: null },
    { id: 'foxes', name: 'Foxes', root: 'character', parent: null, cover: null },
    { id: 'loose', name: 'Loose', root: null, parent: null, cover: null },
  ])
  // the old collection is left where it was, so an older build still sees its folders
  assert.deepEqual((await items(app, 'asset-folders')).map((f: any) => f.id), ['kits', 'foxes', 'loose'])
  assert.deepEqual((await items(app, 'subjects')).map((s: any) => s.folder), ['kits'])

  // a second start sees the folder table already filled (and the move marked) and leaves it alone
  const again = mount(db, file)
  assert.equal((await folders(again, 'subjects')).length, 3)
})

test('a database from before the folder table learns about asset folders, item folders and folder covers', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'library-old-'))
  const file = join(dir, 'canvas-studio.db')
  const old = new DatabaseSync(file)
  old.exec(`CREATE TABLE items (kind TEXT NOT NULL, id TEXT NOT NULL, pos INTEGER NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (kind, id))`)
  old.exec(`CREATE TABLE folders (id TEXT PRIMARY KEY, scope TEXT NOT NULL, root TEXT, parent TEXT, name TEXT NOT NULL DEFAULT '', pos INTEGER NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL)`)
  old.exec("INSERT INTO folders (id, scope, root, parent, name, pos, created, updated) VALUES ('f1', 'assets', NULL, NULL, 'Props', 1, 5, 6)")
  old.exec("INSERT INTO items (kind, id, pos, data, created, updated) VALUES ('subjects', 'a', 1, '{\"id\":\"a\",\"name\":\"A\",\"folder\":\"f1\"}', 5, 6)")
  old.close()

  const db = openDb(file)
  t.after(() => { db.close(); rmSync(dir, { recursive: true, force: true }) })
  const app = mount(db, file)

  assert.deepEqual((await folders(app, 'assets')).map(bare), [{ id: 'f1', name: 'Props', root: null, parent: null, cover: null }])
  assert.equal((await json(await patch(app, '/comfyreel/folders/f1', { cover: 'cloud' }))).cover, 'cloud')
  await call(app, '/comfyreel/media-assets', 'POST', { items: [{ id: 'm1', name: 'M', folder: 'f1' }] })
  assert.deepEqual(await items(app, 'media-assets'), [{ id: 'm1', name: 'M', folder: 'f1' }])
  assert.deepEqual((await items(app, 'subjects')).map((s: any) => [s.id, s.folder]), [['a', 'f1']])
})
