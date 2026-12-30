import { DatabaseSync } from 'node:sqlite'

/** One SQLite file for everything the user makes; JSON documents go in TEXT columns. */
export type Db = DatabaseSync

const SCHEMA = `
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', data TEXT NOT NULL, cover TEXT NOT NULL DEFAULT '',
  custom_cover INTEGER NOT NULL DEFAULT 0, rev INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, updated INTEGER NOT NULL, trashed INTEGER
);
CREATE TABLE IF NOT EXISTS project_versions (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, project TEXT NOT NULL, id TEXT NOT NULL, created INTEGER NOT NULL,
  nodes INTEGER NOT NULL DEFAULT 0, label TEXT NOT NULL DEFAULT '', data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_versions_project ON project_versions(project, created);
CREATE TABLE IF NOT EXISTS prefs (key TEXT PRIMARY KEY, data TEXT NOT NULL, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS items (
  kind TEXT NOT NULL, id TEXT NOT NULL, pos INTEGER NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL,
  folder TEXT,
  PRIMARY KEY (kind, id)
);
CREATE TABLE IF NOT EXISTS folders (
  id TEXT PRIMARY KEY, scope TEXT NOT NULL, root TEXT, parent TEXT, name TEXT NOT NULL DEFAULT '',
  cover TEXT, pos INTEGER NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_folders_scope ON folders(scope, pos);
CREATE TABLE IF NOT EXISTS uploads (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, src TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL DEFAULT '',
  project TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS history (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, pos INTEGER NOT NULL, src TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL DEFAULT '',
  prompt TEXT NOT NULL DEFAULT '', project TEXT NOT NULL DEFAULT '', node TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL,
  rating INTEGER, removed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_history_pos ON history(pos);
CREATE TABLE IF NOT EXISTS voices (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, audio TEXT NOT NULL, lang TEXT, gender TEXT, "desc" TEXT,
  designed INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS skills (
  id TEXT PRIMARY KEY, folder INTEGER NOT NULL DEFAULT 0, files TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1,
  created INTEGER NOT NULL, updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS channels (
  id TEXT PRIMARY KEY, data TEXT NOT NULL, secret TEXT NOT NULL DEFAULT '', pos INTEGER NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS mcp_servers (
  id TEXT PRIMARY KEY, data TEXT NOT NULL, secret TEXT NOT NULL DEFAULT '', pos INTEGER NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, status TEXT NOT NULL, request TEXT NOT NULL, result TEXT, error TEXT,
  remote TEXT, created INTEGER NOT NULL, updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_tasks_status ON tasks(status);
CREATE TABLE IF NOT EXISTS chats (
  id TEXT PRIMARY KEY, project TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', provider TEXT NOT NULL, resume_token TEXT,
  run_mode TEXT NOT NULL DEFAULT 'auto', pinned INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0,
  created_at REAL NOT NULL, updated_at REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_chats_project ON chats(project);
CREATE TABLE IF NOT EXISTS messages (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, chat_id TEXT NOT NULL, role TEXT NOT NULL, blocks TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'done', usage TEXT, created_at REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_messages_chat ON messages(chat_id, seq);
`

export function openDb(file: string): Db {
  const db = new DatabaseSync(file)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;')
  db.exec(SCHEMA)
  addColumns(db)
  return db
}

/** Columns added after a table first shipped: CREATE TABLE IF NOT EXISTS leaves an older table as it was. */
const ADDED_COLUMNS: Record<string, [string, string][]> = {
  items: [['folder', 'TEXT']],
  folders: [['cover', 'TEXT']],
}

const ALTER_ATTEMPTS = 5
const ALTER_BACKOFF_MS = 20

/** node:sqlite is synchronous, so a retry wait has to block the thread; openDb has nothing else to do yet. */
function sleepSync(ms: number) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}

function sqliteText(e: unknown): string {
  if (!(e instanceof Error)) return String(e)
  const detail = (e as Error & { errstr?: string }).errstr ?? ''
  return `${e.message} ${detail}`
}

/** SQLITE_BUSY (5) or SQLITE_LOCKED (6): another process is writing the same file right now. */
function isBusy(e: unknown): boolean {
  const code = (e as { errcode?: number } | undefined)?.errcode
  return code === 5 || code === 6 || /sqlite_busy|sqlite_locked|database (table )?is locked|database is busy/i.test(sqliteText(e))
}

/** Another process won the race for a new column between our PRAGMA and ALTER; the column is there, so keep going. */
function isDuplicateColumn(e: unknown): boolean {
  return /duplicate column name/i.test(sqliteText(e))
}

/**
 * Adds the columns an older database is missing. Two processes can open the same data directory at once (Electron and
 * `npm run serve`), so an ALTER that loses the race either finds the column already added or waits it out briefly.
 */
export function addColumns(db: Db) {
  for (const [table, columns] of Object.entries(ADDED_COLUMNS)) {
    const have = new Set((db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name))
    for (const [name, type] of columns) {
      if (have.has(name)) continue
      let delay = ALTER_BACKOFF_MS
      for (let attempt = 1; attempt <= ALTER_ATTEMPTS; attempt++) {
        try {
          db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`)
          break
        } catch (e) {
          if (isDuplicateColumn(e)) break
          if (!isBusy(e) || attempt === ALTER_ATTEMPTS) throw e
          sleepSync(delay)
          delay *= 2
        }
      }
    }
  }
}

export const nowMs = () => Date.now()

export function newId(bytes = 12): string {
  const a = new Uint8Array(bytes)
  crypto.getRandomValues(a)
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Savepoint names only nest as deep as a call stack gets; a counter keeps them unique per outer transaction. */
interface TxState { seq: number }

const TX_STATES = new WeakMap<Db, TxState>()

/** Runs fn in a write transaction. Nested calls become savepoints, so callers can compose them freely. */
export function tx<T>(db: Db, fn: () => T): T {
  const state = TX_STATES.get(db)
  if (state) return nestedTx(db, state, fn)
  // IMMEDIATE takes the write lock before the first read: a read-then-write transaction cannot lose the lock to
  // another process halfway through and fail with SQLITE_BUSY on its own write.
  db.exec('BEGIN IMMEDIATE')
  TX_STATES.set(db, { seq: 0 })
  try {
    const out = fn()
    db.exec('COMMIT')
    return out
  } catch (e) {
    // COMMIT can fail after the transaction already ended; rolling back then throws again and must not hide e.
    try { db.exec('ROLLBACK') } catch { /* no transaction left to roll back */ }
    throw e
  } finally {
    TX_STATES.delete(db)
  }
}

function nestedTx<T>(db: Db, state: TxState, fn: () => T): T {
  const name = `dsh_sp_${state.seq++}`
  db.exec(`SAVEPOINT ${name}`)
  try {
    const out = fn()
    db.exec(`RELEASE ${name}`)
    return out
  } catch (e) {
    try { db.exec(`ROLLBACK TO ${name}`); db.exec(`RELEASE ${name}`) } catch { /* keep the original error */ }
    throw e
  }
}

/** A small key-value store for settings-like JSON blobs. */
export function kvGet<T>(db: Db, key: string, fallback: T): T {
  const row = db.prepare('SELECT data FROM kv WHERE key = ?').get(key) as { data: string } | undefined
  if (!row) return fallback
  try { return JSON.parse(row.data) as T } catch { return fallback }
}

export function kvSet(db: Db, key: string, value: unknown) {
  db.prepare('INSERT INTO kv (key, data) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET data = excluded.data').run(key, JSON.stringify(value))
}
