import type { Hono } from 'hono'

import type { Ctx } from '../context'
import { badRequest, errorText, jsonBody } from '../http'
import { ChannelStore, PROTOCOLS, SLOT_LABEL, mergeModels } from '../channels/store'
import { MODEL_KINDS, type ModelKind } from '../channels/types'

/** 模型渠道: user-defined providers, their models, and the default model for each function. */
export function channelRoutes(app: Hono, ctx: Ctx, store: ChannelStore) {
  app.get('/api/protocols', (c) => c.json({
    protocols: Object.values(PROTOCOLS).map((p) => ({
      id: p.id, label: p.label, defaultBaseUrl: p.defaultBaseUrl, baseHint: p.baseHint, keyFields: p.keyFields,
      capabilities: (['chat', 'image', 'video', 'speech', 'music', 'sfx', 'transcribe', 'depth'] as const).filter((k) => typeof p[k] === 'function'),
      presets: p.presets?.length ?? 0,
    })),
    kinds: MODEL_KINDS,
    slots: SLOT_LABEL,
  }))

  app.get('/api/channels', (c) => c.json({ channels: store.list(), defaults: store.defaults(), secretStorage: ctx.secrets.kind }))

  app.post('/api/channels', async (c) => {
    const body = await jsonBody(c)
    return c.json(store.create(body))
  })

  app.patch('/api/channels/:id', async (c) => c.json(store.update(c.req.param('id'), await jsonBody(c))))

  app.delete('/api/channels/:id', (c) => {
    store.remove(c.req.param('id'))
    return c.json({ ok: true })
  })

  app.post('/api/channels/reorder', async (c) => {
    const body = await jsonBody(c)
    if (!Array.isArray(body.ids)) throw badRequest('ids must be a list')
    store.reorder(body.ids.map(String))
    return c.json({ ok: true })
  })

  /** Tests the settings in the form before they are saved: returns the models the key can reach. */
  app.post('/api/channels/probe', async (c) => {
    const body = await jsonBody(c)
    let secret = body.secret ?? {}
    const saved = body.id ? store.get(String(body.id)) : null
    if (saved) secret = { ...saved.secret, ...Object.fromEntries(Object.entries(secret).filter(([, v]) => typeof v === 'string' && v.trim())) }
    try {
      const { latencyMs, models } = await store.probe(String(body.protocol ?? 'openai'), String(body.baseUrl ?? ''), secret, body.headers ?? {})
      const merged = mergeModels(Array.isArray(body.models) ? body.models : saved?.channel.models ?? [], models, (body.protocol ?? 'openai'))
      return c.json({ ok: true, latencyMs, count: models.length, models: merged })
    } catch (e) {
      return c.json({ ok: false, error: errorText(e) })
    }
  })

  app.post('/api/channels/:id/test', async (c) => c.json(await store.test(c.req.param('id'))))

  /** Sends one tiny real request to a model, to check that it answers. */
  app.post('/api/channels/:id/models/:model{.+}/ping', async (c) => {
    const ref = store.resolve(`${c.req.param('id')}::${decodeURIComponent(c.req.param('model'))}`)
    const protocol = PROTOCOLS[ref.channel.protocol]
    if (!ref.model.kinds.includes('text') || !protocol.chat) return c.json({ ok: false, error: '只有文字模型可以单独试连；图片、视频模型请在画布上试生成（会消耗额度）' })
    const started = Date.now()
    try {
      const out = await protocol.chat(store.conn(ref.channel, ref.secret, ref.model), ref.model.id, { messages: [{ role: 'user', content: '只回复两个字：在线' }], maxTokens: 16 })
      return c.json({ ok: true, latencyMs: Date.now() - started, reply: out.text.slice(0, 50) })
    } catch (e) {
      return c.json({ ok: false, error: errorText(e) })
    }
  })

  app.get('/api/models', (c) => {
    const kind = c.req.query('kind') as ModelKind | undefined
    return c.json({ models: store.catalog(kind && MODEL_KINDS.includes(kind) ? kind : undefined), defaults: store.defaults() })
  })

  app.get('/api/model-defaults', (c) => c.json(store.defaults()))
  app.put('/api/model-defaults', async (c) => c.json(store.setDefaults(await jsonBody(c))))
}
