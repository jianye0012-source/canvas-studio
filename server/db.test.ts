import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'

import { addColumns, openDb, tx, type Db } from './db'

type Cleanup = { after: (fn: () => void) => void }

function memory(t: Cleanup): Db {
  const db = openDb(':memory:')
  t.after(() => db.close())
  return db
}

function keys(db: Db): string[] {
  return (db.prepare('SELECT key FROM kv ORDER BY key').all() as { key: string }[]).map((r) => r.key)
}

function insert(db: Db, key: string) {
  db.prepare('INSERT INTO kv (key, data) VALUES (?, ?)').run(key, '1')
}

/** A stand-in for DatabaseSync that records SQL and can fail selected statements. */
function fakeDb(exec: (sql: string) => void, columns: (sql: string) => { name: string }[] = () => []): Db {
  return { exec, prepare: (sql: string) => ({ all: () => columns(sql) }) } as unknown as Db
}

function thrownBy(fn: () => unknown): unknown {
  try {
    fn()
  } catch (e) {
    return e
  }
  assert.fail('expected the call to throw')
}

test('a transaction commits its writes and takes the write lock before reading', (t) => {
  const db = memory(t)
  const out = tx(db, () => {
    insert(db, 'committed')
    return 'done'
  })
  assert.equal(out, 'done')
  assert.deepEqual(keys(db), ['committed'])

  const calls: string[] = []
  tx(fakeDb((sql) => calls.push(sql)), () => undefined)
  assert.deepEqual(calls, ['BEGIN IMMEDIATE', 'COMMIT'])
})

test('an error inside a transaction rolls every write back', (t) => {
  const db = memory(t)
  assert.throws(() => tx(db, () => {
    insert(db, 'first')
    insert(db, 'second')
    throw new Error('boom')
  }), /boom/)
  assert.deepEqual(keys(db), [])
})

test('nested transactions commit with the outer one', (t) => {
  const db = memory(t)
  const inner = tx(db, () => {
    insert(db, 'outer-before')
    const value = tx(db, () => {
      insert(db, 'inner')
      return 42
    })
    insert(db, 'outer-after')
    return value
  })
  assert.equal(inner, 42)
  assert.deepEqual(keys(db), ['inner', 'outer-after', 'outer-before'])
})

test('a caught inner failure only rolls back the inner savepoint', (t) => {
  const db = memory(t)
  tx(db, () => {
    insert(db, 'kept')
    assert.throws(() => tx(db, () => {
      insert(db, 'dropped')
      throw new Error('inner failed')
    }), /inner failed/)
    insert(db, 'also-kept')
  })
  assert.deepEqual(keys(db), ['also-kept', 'kept'])
})

test('an uncaught inner failure rolls the whole transaction back', (t) => {
  const db = memory(t)
  assert.throws(() => tx(db, () => {
    insert(db, 'outer')
    tx(db, () => {
      insert(db, 'inner')
      throw new Error('inner failed')
    })
  }), /inner failed/)
  assert.deepEqual(keys(db), [])
})

test('a failing ROLLBACK does not hide the original error', () => {
  const original = new Error('write failed')
  const rollback = new Error('rollback failed')
  const db = fakeDb((sql) => { if (sql === 'ROLLBACK') throw rollback })

  assert.equal(thrownBy(() => tx(db, () => { throw original })), original)
})

test('a failing COMMIT is the error reported, even when the cleanup ROLLBACK fails too', () => {
  const commit = new Error('commit failed')
  const rollback = new Error('rollback failed')
  const calls: string[] = []
  const db = fakeDb((sql) => {
    calls.push(sql)
    if (sql === 'COMMIT') throw commit
    if (sql === 'ROLLBACK') throw rollback
  })

  assert.equal(thrownBy(() => tx(db, () => 'value')), commit)
  assert.deepEqual(calls, ['BEGIN IMMEDIATE', 'COMMIT', 'ROLLBACK'])
})

test('addColumns adds columns an older table lacked and is safe to run again', (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec(`
    CREATE TABLE items (kind TEXT NOT NULL, id TEXT NOT NULL, pos INTEGER NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (kind, id));
    CREATE TABLE folders (id TEXT PRIMARY KEY, scope TEXT NOT NULL, root TEXT, parent TEXT, name TEXT NOT NULL DEFAULT '', pos INTEGER NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL);
    INSERT INTO items (kind, id, pos, data, created, updated) VALUES ('x', '1', 1, '{}', 0, 0);
  `)

  addColumns(db)
  assert.ok(columnsOf(db, 'items').some((c) => c.name === 'folder'))
  assert.ok(columnsOf(db, 'folders').some((c) => c.name === 'cover'))
  assert.equal(rowCountItems(db), 1, 'adding a column keeps existing rows')

  addColumns(db)
  assert.equal(columnsOf(db, 'items').filter((c) => c.name === 'folder').length, 1)
  assert.equal(columnsOf(db, 'folders').filter((c) => c.name === 'cover').length, 1)
})

test('addColumns tolerates a duplicate column added by another process', () => {
  const calls: string[] = []
  const db = fakeDb((sql) => {
    calls.push(sql)
    throw Object.assign(new Error('duplicate column name: folder'), { errcode: 1 })
  }, () => [])
  addColumns(db)
  // one ALTER per table, no retry on the duplicate error
  assert.equal(calls.length, 2)
})

test('addColumns retries a busy ALTER instead of failing startup', () => {
  let calls = 0
  const db = fakeDb(() => {
    calls++
    // the first two attempts for items lose the lock, then the third wins; folders succeeds right away
    if (calls <= 2) throw Object.assign(new Error('database is locked'), { errcode: 5 })
  }, () => [])
  addColumns(db)
  assert.equal(calls, 4)
})

test('addColumns gives up on a non-busy error', () => {
  let calls = 0
  const db = fakeDb(() => {
    calls++
    throw new Error('disk I/O error')
  }, () => [])
  assert.throws(() => addColumns(db), /disk I\/O error/)
  assert.equal(calls, 1)
})

function columnsOf(db: Db, table: string): { name: string }[] {
  return db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
}

function rowCountItems(db: Db): number {
  return (db.prepare('SELECT COUNT(*) AS n FROM items').get() as { n: number }).n
}
