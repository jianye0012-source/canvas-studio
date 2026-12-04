import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Ctx } from '../context'
import { openDb } from '../db'
import { ChannelStore } from './store'
import type { ChannelModel } from './types'

function store(t: { after: (fn: () => void) => void }) {
  const db = openDb(':memory:')
  t.after(() => db.close())
  return new ChannelStore({ db, secrets: { encrypt: (v: string) => v, decrypt: (v: string) => v } } as unknown as Ctx)
}

const models: ChannelModel[] = [
  { id: 'gpt-image-2', kinds: ['image', 'image-edit'], enabled: true, source: 'fetched' },
  { id: 'gpt-6-sol', kinds: ['text'], enabled: true, source: 'fetched' },
]

test('saving a channel fills the slots its models can serve', async (t) => {
  const s = store(t)
  assert.deepEqual(s.defaults(), {})

  s.create({ name: '中转', protocol: 'openai', baseUrl: 'https://relay.example/v1', models, secret: { apiKey: 'k' } })

  const d = s.defaults()
  assert.match(d.image!, /::gpt-image-2$/)
  assert.match(d.imageEdit!, /::gpt-image-2$/)
  assert.match(d.text!, /::gpt-6-sol$/)
  assert.match(d.agent!, /::gpt-6-sol$/)
  // nothing here can do these, so they stay empty rather than getting a wrong model
  assert.equal(d.video, undefined)
  assert.equal(d.speech, undefined)
})

test('a slot pointing at a model that is gone gets replaced, a usable one is left alone', async (t) => {
  const s = store(t)
  const ch = s.create({ name: '中转', protocol: 'openai', baseUrl: 'https://relay.example/v1', models, secret: { apiKey: 'k' } })
  const keep = `${ch.id}::gpt-image-2`
  s.setDefaults({ image: keep, text: `${ch.id}::模型没了`, imageEdit: '别的渠道::x' })

  s.autoAssign()

  const d = s.defaults()
  assert.equal(d.image, keep, '已经可用的不该被动')
  assert.match(d.text!, /::gpt-6-sol$/, '指向已消失模型的应被换掉')
  assert.match(d.imageEdit!, /::gpt-image-2$/, '指向不存在渠道的应被换掉')
})

test('image editing falls back to a plain image model', async (t) => {
  const s = store(t)
  s.create({ name: '中转', protocol: 'openai', baseUrl: 'https://relay.example/v1', secret: { apiKey: 'k' },
    models: [{ id: 'some-image-model', kinds: ['image'], enabled: true, source: 'fetched' }] })

  assert.match(s.defaults().imageEdit!, /::some-image-model$/)
})

test('a RunningHub model keeps the abilities its endpoint path implies', async (t) => {
  const s = store(t)
  const ch = s.create({
    name: 'RH', protocol: 'runninghub', baseUrl: 'https://www.runninghub.cn/openapi/v2', secret: { apiKey: 'k' },
    // no kinds: added by hand in the UI, so the server works them out from the path
    models: [{ id: 'seedream-v4.7/image-to-image', enabled: true, source: 'manual' }] as unknown as ChannelModel[],
  })

  assert.deepEqual(ch.models[0].kinds, ['image', 'image-edit'])
  assert.match(s.defaults().imageEdit!, /seedream-v4\.7\/image-to-image$/)
})
