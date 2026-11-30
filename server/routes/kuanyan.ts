import type { Hono } from 'hono'

import type { Ctx } from '../context'
import { kvGet, kvSet } from '../db'
import { errorText, jsonBody } from '../http'

/** 款研（趋势选款工具）: a separate local app (github.com/jianyechina001-droid/-) that runs its own server, by
 * default on 127.0.0.1:4175. Its API is same-origin-locked so a browser can't read it cross-port; this server talks
 * to it instead (plain server-to-server HTTP has no CORS), and the frontend only ever calls this app's own /api/*.
 */
interface KuanyanSettings { baseUrl: string }

interface KuanyanRecord {
  id: string
  kind: string
  title?: string
  group?: string
  season?: string
  brand?: string
  material?: string
  image?: string
  url?: string
}

export function kuanyanRoutes(app: Hono, ctx: Ctx) {
  const settings = (): KuanyanSettings => ({ baseUrl: 'http://127.0.0.1:4175', ...kvGet<Partial<KuanyanSettings>>(ctx.db, 'kuanyan', {}) })

  app.get('/api/kuanyan', (c) => c.json(settings()))
  app.put('/api/kuanyan', async (c) => {
    const body = await jsonBody(c)
    const next = { ...settings(), ...(typeof body.baseUrl === 'string' ? { baseUrl: body.baseUrl.trim() || 'http://127.0.0.1:4175' } : {}) }
    kvSet(ctx.db, 'kuanyan', next)
    return c.json(next)
  })

  app.get('/api/kuanyan/records', async (c) => {
    const { baseUrl } = settings()
    try {
      const res = await fetch(`${baseUrl}/api/state`, { signal: AbortSignal.timeout(5000) })
      if (!res.ok) return c.json({ records: [], online: false })
      const data = (await res.json()) as { records?: KuanyanRecord[] }
      const records = (data.records ?? []).filter((r) => r.kind === 'product')
      return c.json({ records, online: true })
    } catch {
      return c.json({ records: [], online: false })
    }
  })

  app.get('/api/kuanyan/image', async (c) => {
    const id = c.req.query('id') ?? ''
    if (!/^[a-zA-Z0-9-]{1,80}$/.test(id)) return c.json({ error: '无效款式编号' }, 400)
    const { baseUrl } = settings()
    try {
      const res = await fetch(`${baseUrl}/api/image-download?id=${encodeURIComponent(id)}`, { signal: AbortSignal.timeout(20000) })
      if (!res.ok) return c.json({ error: `款研返回 ${res.status}` }, 502)
      const body = await res.arrayBuffer()
      return new Response(body, { headers: { 'Content-Type': res.headers.get('Content-Type') ?? 'application/octet-stream', 'Cache-Control': 'max-age=86400' } })
    } catch (e) {
      return c.json({ error: `连接款研失败：${errorText(e)}` }, 502)
    }
  })
}
