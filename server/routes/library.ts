import type { Context, Hono } from 'hono'

import type { Ctx } from '../context'
import { newId, nowMs, tx } from '../db'
import { applyProjectChanges } from '../projectChanges'
import { HttpError, badRequest, isInt, isStr, jsonBody, notFound, parseJson } from '../http'
import {
  UPLOAD_KINDS, addFolder, addUploads, importSubjects, isFolderScope, listFolders, listUploads, migrateLegacyFolders, migrateLegacyTags,
  moveFolder, removeUploads, renameFolder, setFolderCover, deleteFolder, type FolderScope, type UploadEntry, type UploadRef,
} from '../libraryStore'

const MEDIA_URL = /^(https?:|\/)/

function autoCover(project: any): string {
  for (const node of project?.nodes ?? []) {
    if (!node || typeof node !== 'object' || !['image', 'video'].includes(node.type)) continue
    const data = node.data && typeof node.data === 'object' ? node.data : {}
    const outputs: unknown[] = Array.isArray(data.outputs) ? data.outputs : []
    const shown = Number.isInteger(data.current) && data.current >= 0 && data.current < outputs.length ? outputs[data.current] : outputs[0]
    if (typeof shown === 'string' && MEDIA_URL.test(shown)) return shown
  }
  return ''
}

interface ProjectRow { id: string; name: string; data: string; cover: string; custom_cover: number; rev: number; created: number; updated: number; trashed: number | null }

const entry = (r: ProjectRow) => ({
  id: r.id, name: r.name, updated: r.updated, created: r.created, cover: r.cover, rev: r.rev,
  ...(r.trashed != null ? { trashed: r.trashed } : {}), ...(r.custom_cover ? { customCover: true } : {}),
})

const ITEM_KINDS: Record<string, boolean> = {
  subjects: true, 'asset-folders': false, palettes: true, 'camera-moves': false, materials: true, 'prompt-presets': true, 'opening-presets': false, templates: true,
  'media-assets': true,
}

/** Collections with a column of their own for the folder an item sits in; everything else stays in the JSON. */
const ITEM_FOLDERS = new Set(['media-assets'])

const HISTORY_MAX = 3000
const HISTORY_TEXT = ['name', 'prompt', 'project', 'node'] as const

/** The folder table's scope, as the folders API calls it. */
function scopeOf(value: unknown): FolderScope {
  if (!isFolderScope(value)) throw badRequest('unknown scope')
  return value
}

function folderName(body: Record<string, any>): string {
  if (!isStr(body.name)) throw badRequest('name must be text')
  return body.name
}

/** A folder's place: under another folder (parent) or under one of the library's built-in roots (root). */
function folderPlace(body: Record<string, any>): { root: string | null; parent: string | null } {
  const root = body.root ?? null
  const parent = body.parent ?? null
  for (const value of [root, parent]) if (value !== null && (!isStr(value) || !value)) throw badRequest('root and parent must be names or null')
  return { root, parent }
}

function uploadRef(raw: any): UploadRef {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !isStr(raw.src) || !raw.src || (raw.project !== undefined && !isStr(raw.project))) {
    throw badRequest('each upload needs a src and a project')
  }
  return { src: raw.src, project: isStr(raw.project) ? raw.project : '' }
}

function uploadItem(raw: any): UploadEntry {
  const known = !!raw && typeof raw === 'object' && !Array.isArray(raw) && (UPLOAD_KINDS as readonly string[]).includes(raw.kind)
  if (!known || (raw.name !== undefined && !isStr(raw.name)) || typeof raw.created !== 'number' || !Number.isFinite(raw.created)) {
    throw badRequest('each upload needs a src, a media kind and a created time')
  }
  return { ...uploadRef(raw), kind: raw.kind, name: isStr(raw.name) ? raw.name : '', created: Math.trunc(raw.created) }
}

/** Projects with versions, user preferences, named collections, the output history and saved voices. */
export function libraryRoutes(app: Hono, ctx: Ctx) {
  const { db } = ctx
  const getRow = (id: string) => db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as ProjectRow | undefined

  // folders used to be a JSON collection; move them into the folder table once so both UIs see one tree
  migrateLegacyFolders(db)
  // the asset library's custom tags used to be a JSON list of their own; merge them into the media asset tags once
  migrateLegacyTags(db)

  const listBody = async (c: Context, key: string): Promise<any[]> => {
    const items = (await jsonBody(c))[key]
    if (!Array.isArray(items)) throw badRequest(`${key} must be a list`)
    return items
  }

  app.get('/comfyreel/projects', (c) => {
    const trashed = c.req.query('trashed') === '1'
    const rows = db.prepare(`SELECT * FROM projects WHERE trashed IS ${trashed ? 'NOT NULL ORDER BY trashed DESC' : 'NULL ORDER BY updated DESC'}`).all() as unknown as ProjectRow[]
    return c.json({ projects: rows.map(entry) })
  })

  app.get('/comfyreel/projects/:pid', (c) => {
    const row = getRow(c.req.param('pid'))
    if (!row) {
      if (c.req.query('optional') === '1') return c.json(null)
      throw notFound('project not found')
    }
    return c.body(row.data, 200, { 'Content-Type': 'application/json' })
  })

  app.put('/comfyreel/projects/:pid', async (c) => {
    const id = c.req.param('pid')
    const body = await jsonBody(c)
    if (!isInt(body.base)) throw badRequest('base must be the revision the save starts from')
    const project = body.project
    if (!project || typeof project !== 'object') throw badRequest('project must be an object')
    const out = tx(db, () => {
      const now = nowMs()
      let row = getRow(id)
      if (row && row.rev !== body.base) throw new HttpError(409, `project changed elsewhere (revision ${row.rev})`, { rev: row.rev })
      const rev = (row?.rev ?? body.base) + 1
      project.rev = rev
      const data = JSON.stringify(project)
      const name = String(project.name ?? '')
      if (!row) {
        db.prepare('INSERT INTO projects (id, name, data, cover, custom_cover, rev, created, updated) VALUES (?, ?, ?, ?, 0, ?, ?, ?)')
          .run(id, name, data, autoCover(project), rev, now, now)
      } else {
        db.prepare('UPDATE projects SET name = ?, data = ?, rev = ?, updated = ?, cover = ? WHERE id = ?')
          .run(name, data, rev, now, row.cover || autoCover(project), id)
      }
      row = getRow(id)!
      return entry(row)
    })
    return c.json(out)
  })

  // an incremental save: the page sends only what it changed, so a large canvas does not travel whole on every edit
  app.post('/comfyreel/projects/:pid/changes', async (c) => {
    const id = c.req.param('pid')
    const body = await jsonBody(c)
    if (!isInt(body.base)) throw badRequest('base must be the revision the save starts from')
    const out = tx(db, () => {
      const row = getRow(id)
      if (!row) throw notFound('project not found')
      if (row.rev !== body.base) throw new HttpError(409, `project changed elsewhere (revision ${row.rev})`, { rev: row.rev })
      const rev = row.rev + 1
      const project = applyProjectChanges(parseJson<Record<string, any>>(row.data, {}), body as never)
      const data = JSON.stringify({ ...project, rev })
      const name = String(project.name ?? '')
      db.prepare('UPDATE projects SET name = ?, data = ?, rev = ?, updated = ?, cover = ? WHERE id = ?')
        .run(name, data, rev, nowMs(), row.cover || autoCover(project), id)
      return { rev }
    })
    return c.json(out)
  })

  app.patch('/comfyreel/projects/:pid', async (c) => {
    const id = c.req.param('pid')
    const body = await jsonBody(c)
    if ('name' in body && !isStr(body.name)) throw badRequest('name must be a string')
    if ('cover' in body && body.cover !== null && !isStr(body.cover)) throw badRequest('cover must be a string or null')
    const row = getRow(id)
    if (!row) throw notFound('project not found')
    if ('name' in body) {
      const project = parseJson<any>(row.data, {})
      project.name = body.name
      project.rev = row.rev + 1
      db.prepare('UPDATE projects SET name = ?, data = ?, rev = ?, updated = ? WHERE id = ?').run(body.name, JSON.stringify(project), row.rev + 1, nowMs(), id)
    }
    if ('cover' in body) {
      const custom = body.cover !== null
      const cover = custom ? body.cover : autoCover(parseJson(getRow(id)!.data, {}))
      db.prepare('UPDATE projects SET custom_cover = ?, cover = ? WHERE id = ?').run(custom ? 1 : 0, cover, id)
    }
    if ('trashed' in body) db.prepare('UPDATE projects SET trashed = ? WHERE id = ?').run(body.trashed ? nowMs() : null, id)
    return c.json(entry(getRow(id)!))
  })

  app.delete('/comfyreel/projects/:pid', (c) => {
    const id = c.req.param('pid')
    // one transaction: a canvas that is gone must not leave chats, history or uploads pointing at nothing
    tx(db, () => {
      db.prepare('DELETE FROM projects WHERE id = ?').run(id)
      db.prepare('DELETE FROM project_versions WHERE project = ?').run(id)
      db.prepare('DELETE FROM messages WHERE chat_id IN (SELECT id FROM chats WHERE project = ?)').run(id)
      db.prepare('DELETE FROM chats WHERE project = ?').run(id)
      db.prepare('DELETE FROM history WHERE project = ?').run(id)
      db.prepare('DELETE FROM uploads WHERE project = ?').run(id)
    })
    return c.json({ ok: true })
  })

  app.post('/comfyreel/projects/:pid/duplicate', async (c) => {
    const row = getRow(c.req.param('pid'))
    if (!row) throw notFound('project not found')
    const body = await jsonBody(c)
    const project = { ...parseJson<any>(row.data, {}), name: String(body.name ?? '') , rev: 1 }
    const now = nowMs()
    const id = newId()
    db.prepare('INSERT INTO projects (id, name, data, cover, custom_cover, rev, created, updated) VALUES (?, ?, ?, ?, ?, 1, ?, ?)')
      .run(id, project.name, JSON.stringify(project), row.custom_cover ? row.cover : autoCover(project), row.custom_cover, now, now)
    return c.json(entry(getRow(id)!))
  })

  app.get('/comfyreel/projects/:pid/versions', (c) => {
    const rows = db.prepare('SELECT id, created, nodes, label FROM project_versions WHERE project = ? ORDER BY created DESC, seq DESC').all(c.req.param('pid'))
    return c.json({ versions: rows })
  })

  app.post('/comfyreel/projects/:pid/versions', async (c) => {
    const pid = c.req.param('pid')
    if (!getRow(pid)) throw notFound('project not found')
    const body = await jsonBody(c)
    if (!body.project || typeof body.project !== 'object') throw badRequest('project must be an object')
    const now = nowMs()
    const nodes = Array.isArray(body.project.nodes) ? body.project.nodes.length : 0
    const label = String(body.label ?? '')
    const vid = newId(12)
    db.prepare('INSERT INTO project_versions (project, id, created, nodes, label, data) VALUES (?, ?, ?, ?, ?, ?)').run(pid, vid, now, nodes, label, JSON.stringify(body.project))
    return c.json({ id: vid, created: now, nodes, label })
  })

  app.get('/comfyreel/projects/:pid/versions/:vid', (c) => {
    const row = db.prepare('SELECT data FROM project_versions WHERE project = ? AND id = ?').get(c.req.param('pid'), c.req.param('vid')) as { data: string } | undefined
    if (!row) throw notFound('version not found')
    return c.body(row.data, 200, { 'Content-Type': 'application/json' })
  })

  app.delete('/comfyreel/projects/:pid/versions/:vid', (c) => {
    db.prepare('DELETE FROM project_versions WHERE project = ? AND id = ?').run(c.req.param('pid'), c.req.param('vid'))
    return c.json({ ok: true })
  })

  // preferences
  const PREF_KEY = /^[\w.-]{1,64}$/
  app.get('/comfyreel/prefs/:key', (c) => {
    const key = c.req.param('key')
    if (!PREF_KEY.test(key)) throw notFound('unknown preference')
    const row = db.prepare('SELECT data FROM prefs WHERE key = ?').get(key) as { data: string } | undefined
    return c.json({ value: row ? parseJson(row.data, null) : null })
  })
  app.put('/comfyreel/prefs/:key', async (c) => {
    const key = c.req.param('key')
    if (!PREF_KEY.test(key)) throw notFound('unknown preference')
    const body = await jsonBody(c)
    db.prepare('INSERT INTO prefs (key, data, updated) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET data = excluded.data, updated = excluded.updated')
      .run(key, JSON.stringify(body.value ?? null), nowMs())
    return c.json({ ok: true })
  })

  // folders of a library: subjects (with built-in kind roots) or the media asset library (without roots)
  app.get('/comfyreel/folders', (c) => c.json({ folders: listFolders(db, scopeOf(c.req.query('scope'))) }))

  app.post('/comfyreel/folders', async (c) => {
    const body = await jsonBody(c)
    const scope = scopeOf(body.scope)
    const name = folderName(body)
    const { root, parent } = folderPlace(body)
    return c.json(addFolder(db, scope, name, root, parent))
  })

  app.patch('/comfyreel/folders/:fid', async (c) => {
    const id = c.req.param('fid')
    const body = await jsonBody(c)
    // the fields are exclusive, in this order: where it sits, then the icon, then the name
    if ('root' in body || 'parent' in body) {
      const { root, parent } = folderPlace(body)
      return c.json(moveFolder(db, id, root, parent))
    }
    if ('cover' in body) {
      if (body.cover !== null && !isStr(body.cover)) throw badRequest('cover must be text or null')
      return c.json(setFolderCover(db, id, body.cover || null))
    }
    return c.json(renameFolder(db, id, folderName(body)))
  })

  app.delete('/comfyreel/folders/:fid', (c) => {
    try {
      deleteFolder(db, c.req.param('fid'))
    } catch (e) {
      if (!(e instanceof HttpError) || e.status !== 404) throw e
    }
    return c.json({ ok: true })
  })

  // the files the user picked in projects, newest first, for the uploads pane
  app.get('/comfyreel/uploads', (c) => c.json({ entries: listUploads(db) }))

  app.post('/comfyreel/uploads', async (c) => {
    const items = new Map<string, UploadEntry>()
    for (const raw of await listBody(c, 'items')) {
      const item = uploadItem(raw)
      items.set(JSON.stringify([item.src, item.project]), item)
    }
    addUploads(db, [...items.values()])
    return c.json({ entries: listUploads(db) })
  })

  app.delete('/comfyreel/uploads', async (c) => {
    removeUploads(db, (await listBody(c, 'items')).map(uploadRef))
    return c.json({ entries: listUploads(db) })
  })

  // turns the subject library into the media asset library once; the app asks again after an upgrade
  app.post('/comfyreel/media-assets/import-subjects', async (c) => {
    const body = await jsonBody(c)
    const names = [body.folders, body.tags]
    const maps = names.every((x) => !!x && typeof x === 'object' && !Array.isArray(x) && Object.values(x).every(isStr))
    if (!maps) throw badRequest('folders and tags must map names to text')
    return c.json({ moved: importSubjects(db, ctx.paths.db, body.folders, body.tags) })
  })

  // named collections
  for (const [kind, newest] of Object.entries(ITEM_KINDS)) {
    const column = ITEM_FOLDERS.has(kind)
    const order = newest ? 'DESC' : 'ASC'
    const split = (item: Record<string, any>): { data: Record<string, any>; folder: string | null } => {
      if (!column) return { data: item, folder: null }
      const { folder, ...data } = item
      return { data, folder: isStr(folder) && folder ? folder : null }
    }
    app.get(`/comfyreel/${kind}`, (c) => {
      const rows = db.prepare(`SELECT data, folder FROM items WHERE kind = ? ORDER BY pos ${order}`).all(kind) as { data: string; folder: string | null }[]
      return c.json({
        items: rows.map((r) => {
          const item = parseJson<Record<string, any>>(r.data, {})
          if (column) {
            if (r.folder != null) item.folder = r.folder
            else delete item.folder
          }
          return item
        }),
      })
    })
    app.post(`/comfyreel/${kind}`, async (c) => {
      const body = await jsonBody(c)
      const items = body.items
      if (!Array.isArray(items) || !items.every((i) => i && typeof i === 'object' && isStr(i.id) && i.id)) throw badRequest('items must be a list of objects with an id')
      if (new Set(items.map((i) => i.id)).size !== items.length) throw badRequest('items must have distinct ids')
      if (column && !items.every((i) => i.folder === undefined || i.folder === null || isStr(i.folder))) throw badRequest('folder must be text or null')
      tx(db, () => {
        const now = nowMs()
        const known = new Set((db.prepare('SELECT id FROM items WHERE kind = ?').all(kind) as { id: string }[]).map((r) => r.id))
        const fresh = items.filter((i) => !known.has(i.id))
        let top = (db.prepare('SELECT MAX(pos) AS m FROM items WHERE kind = ?').get(kind) as { m: number | null }).m ?? 0
        const insert = column
          ? db.prepare('INSERT INTO items (kind, id, pos, data, created, updated, folder) VALUES (?, ?, ?, ?, ?, ?, ?)')
          : db.prepare('INSERT INTO items (kind, id, pos, data, created, updated) VALUES (?, ?, ?, ?, ?, ?)')
        const update = column
          ? db.prepare('UPDATE items SET data = ?, updated = ?, folder = ? WHERE kind = ? AND id = ?')
          : db.prepare('UPDATE items SET data = ?, updated = ? WHERE kind = ? AND id = ?')
        for (const item of newest ? [...fresh].reverse() : fresh) {
          top += 1
          const { data, folder } = split(item)
          if (column) insert.run(kind, item.id, top, JSON.stringify(data), now, now, folder)
          else insert.run(kind, item.id, top, JSON.stringify(data), now, now)
        }
        for (const item of items.filter((i) => known.has(i.id))) {
          const { data, folder } = split(item)
          if (column) update.run(JSON.stringify(data), now, folder, kind, item.id)
          else update.run(JSON.stringify(data), now, kind, item.id)
        }
      })
      return c.json({ ok: true })
    })
    app.delete(`/comfyreel/${kind}/:iid`, (c) => {
      db.prepare('DELETE FROM items WHERE kind = ? AND id = ?').run(kind, c.req.param('iid'))
      return c.json({ ok: true })
    })
  }

  // output history
  const historyEntries = () => {
    const rows = db.prepare('SELECT * FROM history WHERE removed = 0 ORDER BY pos DESC').all() as any[]
    return { entries: rows.map((r) => ({ src: r.src, kind: r.kind, name: r.name, prompt: r.prompt, project: r.project, node: r.node, created: r.created, ...(r.rating != null ? { rating: r.rating } : {}) })) }
  }
  app.get('/comfyreel/history', (c) => c.json(historyEntries()))
  app.post('/comfyreel/history', async (c) => {
    const body = await jsonBody(c)
    if (!Array.isArray(body.items)) throw badRequest('items must be a list')
    let items = body.items.map((raw: any) => {
      const ok = raw && isStr(raw.src) && raw.src && isStr(raw.kind) && typeof raw.created === 'number' && HISTORY_TEXT.every((k) => raw[k] === undefined || isStr(raw[k]))
      if (!ok || (raw.rating !== undefined && !isInt(raw.rating))) throw badRequest('each entry needs a src, a kind, a created time and text fields')
      return { ...raw, created: Math.floor(raw.created) }
    })
    tx(db, () => {
      let positions: number[]
      if (body.at === 'end') {
        const known = new Set((db.prepare('SELECT src FROM history').all() as { src: string }[]).map((r) => r.src))
        items = items.filter((i: any) => !known.has(i.src))
        const low = (db.prepare('SELECT MIN(pos) AS m FROM history').get() as { m: number | null }).m ?? 0
        positions = items.map((_: unknown, n: number) => low - n - 1)
      } else {
        const top = (db.prepare('SELECT MAX(pos) AS m FROM history').get() as { m: number | null }).m ?? 0
        positions = items.map((_: unknown, n: number) => top + items.length - n)
      }
      const ins = db.prepare('INSERT INTO history (pos, src, kind, name, prompt, project, node, created, rating) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      items.forEach((i: any, n: number) => ins.run(positions[n], i.src, i.kind, i.name ?? '', i.prompt ?? '', i.project ?? '', i.node ?? '', i.created, i.rating ?? null))
      db.prepare(`DELETE FROM history WHERE seq NOT IN (SELECT seq FROM history ORDER BY pos DESC LIMIT ${HISTORY_MAX})`).run()
    })
    return c.json(historyEntries())
  })
  app.patch('/comfyreel/history', async (c) => {
    const body = await jsonBody(c)
    if (!Array.isArray(body.srcs) || !body.srcs.every(isStr)) throw badRequest('srcs must be a list of strings')
    const sets: string[] = []
    const vals: (number | string)[] = []
    if ('rating' in body) {
      if (!isInt(body.rating)) throw badRequest('rating must be a number')
      sets.push('rating = ?'); vals.push(body.rating)
    }
    if (body.removed === true) sets.push('removed = 1')
    if (!sets.length) throw badRequest('nothing to change')
    const stmt = db.prepare(`UPDATE history SET ${sets.join(', ')} WHERE src = ?`)
    tx(db, () => { for (const src of body.srcs) stmt.run(...vals, src) })
    return c.json(historyEntries())
  })

  // saved voices
  const voiceEntry = (r: any) => ({
    id: r.id, name: r.name, audio: r.audio, ...(r.lang ? { lang: r.lang } : {}), ...(r.gender ? { gender: r.gender } : {}), ...(r.desc ? { desc: r.desc } : {}),
    ...(r.designed ? { designed: true } : {}),
  })
  app.get('/comfyreel/voices', (c) => c.json({ voices: (db.prepare('SELECT * FROM voices ORDER BY created DESC').all() as any[]).map(voiceEntry) }))
  app.post('/comfyreel/voices', async (c) => {
    const body = await jsonBody(c)
    for (const key of ['name', 'audio']) if (!isStr(body[key]) || !body[key].trim()) throw badRequest(`${key} must be a non-empty string`)
    const id = newId()
    const now = nowMs()
    db.prepare('INSERT INTO voices (id, name, audio, lang, gender, "desc", designed, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, body.name.trim(), body.audio, body.lang || null, body.gender || null, body.desc || null, body.designed ? 1 : 0, now, now)
    return c.json(voiceEntry(db.prepare('SELECT * FROM voices WHERE id = ?').get(id)))
  })
  app.patch('/comfyreel/voices/:vid', async (c) => {
    const body = await jsonBody(c)
    if (!isStr(body.name) || !body.name.trim()) throw badRequest('name must be a non-empty string')
    const res = db.prepare('UPDATE voices SET name = ?, updated = ? WHERE id = ?').run(body.name.trim(), nowMs(), c.req.param('vid'))
    if (!res.changes) throw notFound()
    return c.json(voiceEntry(db.prepare('SELECT * FROM voices WHERE id = ?').get(c.req.param('vid'))))
  })
  app.delete('/comfyreel/voices/:vid', (c) => {
    db.prepare('DELETE FROM voices WHERE id = ?').run(c.req.param('vid'))
    return c.json({ ok: true })
  })
}
