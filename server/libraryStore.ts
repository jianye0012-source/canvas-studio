import { copyFileSync, existsSync } from 'node:fs'

import type { Db } from './db'
import { kvGet, kvSet, newId, nowMs, tx } from './db'
import { badRequest, isStr, notFound, parseJson } from './http'

/** The two libraries whose folders share one table: subjects (built-in kind roots) and the media asset library. */
export const FOLDER_SCOPES = ['subjects', 'assets'] as const
export type FolderScope = (typeof FOLDER_SCOPES)[number]

/** Libraries whose folders keep a built-in root column (subjects: character, scene, ...); assets have no roots. */
const ROOTED: Record<FolderScope, boolean> = { subjects: true, assets: false }

/** Libraries whose folders take their items with them when deleted; the others move the items up. */
const EMPTIED_ON_DELETE = new Set<FolderScope>(['assets'])

export const UPLOAD_KINDS = ['image', 'video', 'audio'] as const
export type UploadKind = (typeof UPLOAD_KINDS)[number]
export const UPLOADS_MAX = 3000

export const ASSET_KINDS = ['character', 'scene', 'prop', 'effect', 'other', 'none'] as const
const ASSET_TYPES: Record<string, string> = { scene: 'scene', prop: 'prop' }
const ASSET_FOLDER_DEPTH = 3

export interface FolderRow {
  id: string
  scope: string
  root: string | null
  parent: string | null
  name: string
  cover: string | null
  pos: number
  created: number
  updated: number
}

export interface FolderView {
  id: string
  name: string
  root: string | null
  parent: string | null
  cover: string | null
  created: number
}

export interface UploadEntry { src: string; kind: string; name: string; project: string; created: number }

export interface UploadRef { src: string; project: string }

interface ItemRow { id: string; pos: number; data: string; created: number }

const FOLDER_COLUMNS = 'id, scope, root, parent, name, cover, pos, created, updated'

const folderView = (f: FolderRow): FolderView => ({ id: f.id, name: f.name, root: f.root, parent: f.parent, cover: f.cover, created: f.created })

const uploadEntry = (r: UploadEntry): UploadEntry => ({ src: r.src, kind: r.kind, name: r.name, project: r.project, created: r.created })

export function isFolderScope(value: unknown): value is FolderScope {
  return isStr(value) && (FOLDER_SCOPES as readonly string[]).includes(value)
}

function folderById(db: Db, id: string): FolderRow {
  const row = db.prepare(`SELECT ${FOLDER_COLUMNS} FROM folders WHERE id = ?`).get(id) as FolderRow | undefined
  if (!row) throw notFound(`no folder ${id}`)
  return row
}

function placeOf(scope: FolderScope, root: string | null, parent: string | null): string | null {
  return ROOTED[scope] && parent == null ? root : null
}

// ---------------------------------------------------------------- folders

export function listFolders(db: Db, scope: FolderScope): FolderView[] {
  const rows = db.prepare(`SELECT ${FOLDER_COLUMNS} FROM folders WHERE scope = ? ORDER BY pos`).all(scope) as unknown as FolderRow[]
  return rows.map(folderView)
}

export function addFolder(db: Db, scope: FolderScope, name: string, root: string | null, parent: string | null): FolderView {
  return tx(db, () => {
    if (parent != null) {
      const above = folderById(db, parent)
      if (above.scope !== scope) throw badRequest('the parent folder belongs to another library')
    }
    const top = (db.prepare('SELECT MAX(pos) AS m FROM folders').get() as { m: number | null }).m ?? 0
    const now = nowMs()
    const id = newId(6)
    db.prepare('INSERT INTO folders (id, scope, root, parent, name, cover, pos, created, updated) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?)')
      .run(id, scope, placeOf(scope, root, parent), parent, name, top + 1, now, now)
    return folderView(folderById(db, id))
  })
}

export function renameFolder(db: Db, id: string, name: string): FolderView {
  return tx(db, () => {
    folderById(db, id)
    db.prepare('UPDATE folders SET name = ?, updated = ? WHERE id = ?').run(name, nowMs(), id)
    return folderView(folderById(db, id))
  })
}

export function setFolderCover(db: Db, id: string, cover: string | null): FolderView {
  return tx(db, () => {
    folderById(db, id)
    db.prepare('UPDATE folders SET cover = ?, updated = ? WHERE id = ?').run(cover, nowMs(), id)
    return folderView(folderById(db, id))
  })
}

export function moveFolder(db: Db, id: string, root: string | null, parent: string | null): FolderView {
  return tx(db, () => {
    const folder = folderById(db, id)
    for (let above = parent; above != null;) {
      if (above === id) throw badRequest('a folder cannot move into itself')
      const target = folderById(db, above)
      if (target.scope !== folder.scope) throw badRequest('the parent folder belongs to another library')
      above = target.parent
    }
    db.prepare('UPDATE folders SET root = ?, parent = ?, updated = ? WHERE id = ?')
      .run(placeOf(folder.scope as FolderScope, root, parent), parent, nowMs(), id)
    return folderView(folderById(db, id))
  })
}

/** Deletes one folder: in an emptied library its folders and assets go with it, elsewhere what it holds moves up. */
export function deleteFolder(db: Db, id: string): void {
  tx(db, () => {
    const folder = folderById(db, id)
    const top = folder.scope as FolderScope
    if (EMPTIED_ON_DELETE.has(top)) {
      const ids = [id]
      for (let i = 0; i < ids.length; i++) ids.push(...(db.prepare('SELECT id FROM folders WHERE parent = ?').all(ids[i]) as { id: string }[]).map((r) => r.id))
      const marks = ids.map(() => '?').join(', ')
      db.prepare(`DELETE FROM items WHERE kind = 'media-assets' AND folder IN (${marks})`).run(...ids)
      db.prepare(`DELETE FROM folders WHERE id IN (${marks})`).run(...ids)
      return
    }
    db.prepare('UPDATE folders SET parent = ?, root = ? WHERE parent = ?').run(folder.parent, folder.root, id)
    for (const row of db.prepare("SELECT id, data FROM items WHERE kind = 'subjects'").all() as { id: string; data: string }[]) {
      const subject = parseJson<Record<string, any>>(row.data, {})
      if (!subject || subject.folder !== id) continue
      if (folder.parent == null) delete subject.folder
      else subject.folder = folder.parent
      if (folder.root != null) subject.kind = folder.root
      db.prepare("UPDATE items SET data = ? WHERE kind = 'subjects' AND id = ?").run(JSON.stringify(subject), row.id)
    }
    db.prepare('DELETE FROM folders WHERE id = ?').run(id)
  })
}

// ---------------------------------------------------------------- uploads

export function listUploads(db: Db): UploadEntry[] {
  const rows = db.prepare('SELECT src, kind, name, project, created FROM uploads ORDER BY seq DESC').all() as unknown as UploadEntry[]
  return rows.map(uploadEntry)
}

export function addUploads(db: Db, items: UploadEntry[]): void {
  tx(db, () => {
    const drop = db.prepare('DELETE FROM uploads WHERE src = ? AND project = ?')
    for (const i of items) drop.run(i.src, i.project)
    const add = db.prepare('INSERT INTO uploads (src, kind, name, project, created) VALUES (?, ?, ?, ?, ?)')
    for (const i of items) add.run(i.src, i.kind, i.name, i.project, i.created)
    db.prepare(`DELETE FROM uploads WHERE seq NOT IN (SELECT seq FROM uploads ORDER BY seq DESC LIMIT ${UPLOADS_MAX})`).run()
  })
}

export function removeUploads(db: Db, items: UploadRef[]): void {
  if (!items.length) return
  tx(db, () => {
    const drop = db.prepare('DELETE FROM uploads WHERE src = ? AND project = ?')
    for (const i of items) drop.run(i.src, i.project)
  })
}

// ---------------------------------------------------------------- preferences (the pages' JSON blobs)

export function readPrefValue(db: Db, key: string): unknown {
  const row = db.prepare('SELECT data FROM prefs WHERE key = ?').get(key) as { data: string } | undefined
  return row ? parseJson(row.data, null) : null
}

export function writePrefValue(db: Db, key: string, value: unknown): void {
  db.prepare('INSERT INTO prefs (key, data, updated) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET data = excluded.data, updated = excluded.updated')
    .run(key, JSON.stringify(value ?? null), nowMs())
}

// ---------------------------------------------------------------- legacy folders

/** Marks the one-time move of the old `asset-folders` JSON collection into the folder table. */
const FOLDERS_MOVED = 'migrated:asset-folders'
const MEDIA_ASSET_TAGS = 'media-asset-tags'

/**
 * Moves folders kept as items of the old `asset-folders` collection into the folder table as subject folders.
 *
 * Runs once: only while the folder table is still empty, and only when the old collection has rows. The old rows stay
 * where they are so an older build keeps working; the ids are kept so subjects that point at a folder still find it.
 */
export function migrateLegacyFolders(db: Db): void {
  if (kvGet(db, FOLDERS_MOVED, false)) return
  const empty = (db.prepare('SELECT COUNT(*) AS n FROM folders').get() as { n: number }).n === 0
  if (!empty) return
  const rows = db.prepare("SELECT id, pos, data, created, updated FROM items WHERE kind = 'asset-folders' ORDER BY pos").all() as
    { id: string; pos: number; data: string; created: number; updated: number }[]
  if (!rows.length) {
    kvSet(db, FOLDERS_MOVED, true)
    return
  }
  const old = rows.map((r) => ({ row: r, folder: parseJson<Record<string, any>>(r.data, {}) }))
  const known = new Set(old.map(({ row, folder }) => (isStr(folder.id) ? folder.id : row.id)))
  tx(db, () => {
    const add = db.prepare("INSERT OR IGNORE INTO folders (id, scope, root, parent, name, cover, pos, created, updated) VALUES (?, 'subjects', ?, ?, ?, NULL, ?, ?, ?)")
    for (const { row, folder } of old) {
      const id = isStr(folder.id) ? folder.id : row.id
      const parent = isStr(folder.parent) && folder.parent ? folder.parent : null
      const root = parent && !known.has(parent) ? parent : null
      add.run(id, root, parent && known.has(parent) ? parent : null, isStr(folder.name) ? folder.name : '', row.pos, row.created, row.updated)
    }
    kvSet(db, FOLDERS_MOVED, true)
  })
}

// ---------------------------------------------------------------- legacy tags

/** Marks the one-time merge of the old `asset-tags` JSON list into `media-asset-tags`. */
const TAGS_MERGED = 'migrated:asset-tags'

/**
 * Merges the custom tag list of a 2.15.1 asset library (the old `asset-tags` collection) into `media-asset-tags`.
 *
 * Runs once: tags already on assets move with the subjects, but the library's filter list would be lost otherwise.
 */
export function migrateLegacyTags(db: Db): void {
  if (kvGet(db, TAGS_MERGED, false)) return
  const legacy = readPrefValue(db, 'asset-tags')
  const current = readPrefValue(db, MEDIA_ASSET_TAGS)
  const old = Array.isArray(legacy) ? legacy.filter(isStr) : []
  const have = Array.isArray(current) ? current.filter(isStr) : []
  const merged = [...new Set([...old, ...have])]
  tx(db, () => {
    if (old.length) writePrefValue(db, MEDIA_ASSET_TAGS, merged)
    kvSet(db, TAGS_MERGED, true)
  })
}

// ---------------------------------------------------------------- subjects -> media assets

const SUBJECTS_DONE = 'subjects-to-assets'

function backupBeforeAssets(db: Db, dbPath: string): void {
  if (!dbPath || dbPath === ':memory:') return
  const copy = `${dbPath}.before-assets`
  if (existsSync(copy)) return
  try {
    db.exec(`VACUUM INTO '${copy.replace(/'/g, "''")}'`)
  } catch {
    try { copyFileSync(dbPath, copy) } catch { /* nothing to copy: the database keeps running without a backup */ }
  }
}

function text(value: unknown, fallback = ''): string {
  return isStr(value) ? value : fallback
}

function subjectItems(subject: Record<string, any>, now: number): { type: string; data: Record<string, unknown>; addedAt: number }[] {
  const name = text(subject.name)
  const video = isStr(subject.video) && subject.video ? subject.video : undefined
  const image = text(subject.image)
  const main = { name, prompt: text(subject.description), outputs: [video || image] }
  const angles = (Array.isArray(subject.angles) ? subject.angles : []).map((url: unknown, i: number) => ({
    type: 'image', data: { name: `${name} ${i + 2}`, outputs: [url] }, addedAt: now,
  }))
  return [{ type: video ? 'video' : 'image', data: main, addedAt: now }, ...angles]
}

/** Turns every subject that is not a character into a media asset, once; returns how many moved. */
export function importSubjects(db: Db, dbPath: string, folders: Record<string, string>, tags: Record<string, string>): number {
  if (readPrefValue(db, SUBJECTS_DONE)) return 0
  const pending = (db.prepare("SELECT id, pos, data, created FROM items WHERE kind = 'subjects' ORDER BY pos").all() as unknown as ItemRow[])
    .filter((row) => parseJson<Record<string, any>>(row.data, {}).kind !== 'character')
  if (pending.length) backupBeforeAssets(db, dbPath)
  return tx(db, () => {
    if (readPrefValue(db, SUBJECTS_DONE)) return 0
    const now = nowMs()
    const rows = (db.prepare("SELECT id, pos, data, created FROM items WHERE kind = 'subjects' ORDER BY pos").all() as unknown as ItemRow[])
      .filter((row) => parseJson<Record<string, any>>(row.data, {}).kind !== 'character')
    const chains = new Map<string, FolderRow>()
    for (const f of db.prepare(`SELECT ${FOLDER_COLUMNS} FROM folders WHERE scope = 'subjects'`).all() as unknown as FolderRow[]) chains.set(f.id, f)
    let folderPos = (db.prepare('SELECT MAX(pos) AS m FROM folders').get() as { m: number | null }).m ?? 0
    let assetPos = (db.prepare("SELECT MAX(pos) AS m FROM items WHERE kind = 'media-assets'").get() as { m: number | null }).m ?? 0
    const made = new Map<string, string>()
    const folderFor = (key: string, name: string, parent: string | null, reuse: boolean): string => {
      const had = made.get(key)
      if (had) return had
      let found: string | null = null
      if (reuse) {
        const row = db.prepare("SELECT id FROM folders WHERE scope = 'assets' AND parent IS NULL AND name = ? ORDER BY pos LIMIT 1").get(name) as { id: string } | undefined
        found = row?.id ?? null
      }
      if (!found) {
        folderPos += 1
        found = newId(6)
        db.prepare("INSERT INTO folders (id, scope, root, parent, name, cover, pos, created, updated) VALUES (?, 'assets', NULL, ?, ?, NULL, ?, ?, ?)")
          .run(found, parent, name, folderPos, now, now)
      }
      made.set(key, found)
      return found
    }
    const named: string[] = []
    const add = db.prepare("INSERT INTO items (kind, id, pos, data, created, updated, folder) VALUES ('media-assets', ?, ?, ?, ?, ?, ?)")
    const drop = db.prepare("DELETE FROM items WHERE kind = 'subjects' AND id = ?")
    let moved = 0
    for (const row of rows) {
      const subject = parseJson<Record<string, any>>(row.data, {}) ?? {}
      const kind = isStr(subject.kind) && (ASSET_KINDS as readonly string[]).includes(subject.kind) ? subject.kind : 'other'
      const chain: FolderRow[] = []
      for (let f = chains.get(text(subject.folder)); f; f = f.parent ? chains.get(f.parent) : undefined) chain.unshift(f)
      const root = chain.length ? chain[0].root ?? kind : kind
      const steps: { key: string; name: string; reuse: boolean }[] = []
      if (root != null && Object.prototype.hasOwnProperty.call(folders, root)) steps.push({ key: `kind:${root}`, name: folders[root], reuse: true })
      for (const f of chain) steps.push({ key: f.id, name: f.name, reuse: false })
      let parent: string | null = null
      for (const step of steps.slice(0, ASSET_FOLDER_DEPTH)) parent = folderFor(step.key, step.name, parent, step.reuse)
      const own = [...new Set((Array.isArray(subject.tags) ? subject.tags : [])
        .filter(isStr)
        .map((tag) => Object.entries(tags).find(([key, label]) => tag === key || tag === label)?.[0] ?? tag))]
      for (const tag of own) if (!(tag in tags) && !named.includes(tag)) named.push(tag)
      const cover = text(subject.image) || text(subject.video)
      const asset = {
        id: row.id, name: text(subject.name), type: ASSET_TYPES[kind] ?? 'other',
        ...(cover ? { cover } : {}), ...(own.length ? { tags: own } : {}),
        items: subjectItems(subject, now), created: typeof subject.created === 'number' ? subject.created : 0,
      }
      assetPos += 1
      add.run(row.id, assetPos, JSON.stringify(asset), row.created, now, parent)
      drop.run(row.id)
      moved += 1
    }
    const have = readPrefValue(db, MEDIA_ASSET_TAGS)
    const known = Array.isArray(have) ? have.filter(isStr) : []
    const fresh = named.filter((tag) => !known.includes(tag))
    if (fresh.length) writePrefValue(db, MEDIA_ASSET_TAGS, [...known, ...fresh])
    writePrefValue(db, SUBJECTS_DONE, true)
    return moved
  })
}
