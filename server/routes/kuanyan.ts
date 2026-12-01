import type { Hono } from 'hono'

import type { Ctx } from '../context'
import { kvGet, kvSet } from '../db'
import { badRequest, errorText, jsonBody } from '../http'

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

interface KuanyanBrand { id: string; name: string; enabled: boolean; groups: string[] }

const supportsGroup = (brand: KuanyanBrand, group: string) => brand.enabled && brand.groups.includes(group)

interface KuanyanJobSource { brandId: string; name: string; status: string }
interface KuanyanJob { id: string; status: string; sources: KuanyanJobSource[] }

export function kuanyanRoutes(app: Hono, ctx: Pick<Ctx, 'db'>) {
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
      if (!res.ok) return c.json({ records: [], groups: [], seasons: [], online: false })
      const data = (await res.json()) as { records?: KuanyanRecord[]; groups?: string[]; seasons?: string[]; brands?: KuanyanBrand[] }
      const records = (data.records ?? []).filter((r) => r.kind === 'product')
      const groups = (data.groups ?? []).filter((group) => data.brands?.some((brand) => supportsGroup(brand, group)))
      return c.json({ records, groups, seasons: data.seasons ?? [], online: true })
    } catch {
      return c.json({ records: [], groups: [], seasons: [], online: false })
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

  /** Kicks off a real 款研 search (its own job: pick matching brands for the 人群, search each for the query,
   * pull in product shots) instead of only browsing what's already been collected before. */
  app.post('/api/kuanyan/search', async (c) => {
    const body = await jsonBody(c)
    const { query, group, season } = body
    if (typeof query !== 'string' || !query.trim() || typeof group !== 'string' || typeof season !== 'string') throw badRequest('缺少搜索需求、人群或季节')
    const { baseUrl } = settings()
    try {
      const stateRes = await fetch(`${baseUrl}/api/state`, { signal: AbortSignal.timeout(5000) })
      if (!stateRes.ok) return c.json({ error: '款研没有响应，请稍等它启动完成' }, 502)
      const { brands = [] } = (await stateRes.json()) as { brands?: KuanyanBrand[] }
      const brandIds = brands.filter((b) => supportsGroup(b, group)).map((b) => b.id)
      if (!brandIds.length) return c.json({ error: `没有适用于「${group}」的已启用品牌` }, 400)
      const res = await fetch(`${baseUrl}/api/search`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: baseUrl }, body: JSON.stringify({ query: query.trim(), group, season, brandIds }), signal: AbortSignal.timeout(10000) })
      const data = (await res.json()) as { job?: KuanyanJob; error?: string }
      if (!res.ok) return c.json({ error: data.error ?? `款研返回 ${res.status}` }, 502)
      return c.json({ job: data.job })
    } catch (e) {
      return c.json({ error: `连接款研失败：${errorText(e)}` }, 502)
    }
  })

  /** Advances a search job by one brand; the caller keeps calling this until the job's status is "completed". */
  app.post('/api/kuanyan/jobs/:id/step', async (c) => {
    const id = c.req.param('id')
    const { baseUrl } = settings()
    try {
      const res = await fetch(`${baseUrl}/api/jobs/step`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: baseUrl }, body: JSON.stringify({ id }), signal: AbortSignal.timeout(30000) })
      const data = await res.json()
      if (!res.ok) return c.json({ error: (data as { error?: string }).error ?? `款研返回 ${res.status}` }, 502)
      return c.json(data)
    } catch (e) {
      return c.json({ error: `连接款研失败：${errorText(e)}` }, 502)
    }
  })
}
