import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Hono } from 'hono'

import { openDb } from '../db'
import { kuanyanRoutes } from './kuanyan'

test('lists only search groups supported by enabled brands while keeping importable records', async (t) => {
  const db = openDb(':memory:')
  t.after(() => db.close())
  const app = new Hono()
  kuanyanRoutes(app, { db })

  const groups = ['女装', '小童', '大童']
  const records = [{ id: 'product-1', kind: 'product' }]
  const brands = [
    { id: 'a', enabled: true, groups: ['大童', '女装'] },
    { id: 'b', enabled: false, groups: ['小童'] },
  ]
  t.mock.method(globalThis, 'fetch', async () => Response.json({ brands, groups, records, seasons: ['27SS'] }))

  const response = await app.request('/api/kuanyan/records')
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { online: true, groups: ['女装', '大童'], records, seasons: ['27SS'] })

  brands[0].enabled = false
  const disabled = await app.request('/api/kuanyan/records')
  assert.deepEqual(await disabled.json(), { online: true, groups: [], records, seasons: ['27SS'] })
})
