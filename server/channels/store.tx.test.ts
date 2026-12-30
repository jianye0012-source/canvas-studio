import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Ctx } from '../context'
import { openDb, type Db } from '../db'
import { ChannelStore } from './store'
import type { ChannelModel, ChannelSecret } from './types'

type Cleanup = { after: (fn: () => void) => void }

const plainSecrets = { encrypt: (v: string) => v, decrypt: (v: string) => v }

const models: ChannelModel[] = [
  { id: 'gpt-image-2', kinds: ['image'], enabled: true, source: 'fetched' },
  { id: 'gpt-6-sol', kinds: ['text'], enabled: true, source: 'fetched' },
]

function setup(t: Cleanup) {
  const db = openDb(':memory:')
  t.after(() => db.close())
  const ctx = { db, secrets: plainSecrets } as unknown as Ctx
  return { db, ctx, store: new ChannelStore(ctx) }
}

/** A Db facade that fails the statements matching `fail`, to prove a write is rolled back as a unit. */
function failingDb(real: Db, fail: RegExp): Db {
  const failed = () => { throw new Error('simulated write failure') }
  return {
    exec: (sql: string) => real.exec(sql),
    prepare: (sql: string) => (fail.test(sql) ? { run: failed, get: failed, all: failed } : real.prepare(sql)),
  } as unknown as Db
}

function make(store: ChannelStore, secret: ChannelSecret = { apiKey: 'sk-old-key' }) {
  return store.create({ name: '中转', protocol: 'openai', baseUrl: 'https://relay.example/v1', models, secret })
}

test('the key hint only keeps the last four characters of the key', (t) => {
  const { store } = setup(t)
  const ch = make(store, { apiKey: 'sk-live-1234567890wxyz' })

  const view = store.view(ch.id)
  assert.equal(view.hasKey, true)
  assert.equal(view.keyHint, 'wxyz')
  assert.equal(store.get(ch.id)!.secret.apiKey, 'sk-live-1234567890wxyz', 'the stored key stays complete')
})

test('removing a channel also clears the default slots that pointed at it', (t) => {
  const { store } = setup(t)
  const ch = make(store)
  store.setDefaults({ text: `${ch.id}::gpt-6-sol`, image: 'other::some-image' })

  store.remove(ch.id)

  assert.equal(store.get(ch.id), null)
  assert.deepEqual(store.defaults(), { image: 'other::some-image' })
})

test('a failing secret write rolls the channel data back too', (t) => {
  const { db, ctx, store } = setup(t)
  const ch = make(store, { apiKey: 'sk-old-key' })
  const broken = new ChannelStore({ ...ctx, db: failingDb(db, /UPDATE channels SET secret = \?/) })

  assert.throws(() => broken.update(ch.id, { name: '新名字', secret: { apiKey: 'sk-new-key' } }), /simulated write failure/)

  const after = store.get(ch.id)!
  assert.equal(after.channel.name, '中转', 'the name update is rolled back with the failed secret update')
  assert.equal(after.secret.apiKey, 'sk-old-key')
})

test('a failing default-model cleanup rolls the channel deletion back', (t) => {
  const { db, ctx, store } = setup(t)
  const ch = make(store)
  store.setDefaults({ text: `${ch.id}::gpt-6-sol` })
  const broken = new ChannelStore({ ...ctx, db: failingDb(db, /INSERT INTO kv/) })

  assert.throws(() => broken.remove(ch.id), /simulated write failure/)

  assert.ok(store.get(ch.id), 'the channel must survive when its default slots cannot be cleaned up')
  assert.deepEqual(store.defaults(), { text: `${ch.id}::gpt-6-sol` })
})
