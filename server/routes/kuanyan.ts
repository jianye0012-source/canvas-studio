import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Hono } from 'hono'

import type { Ctx } from '../context'
import { kvGet, kvSet, newId } from '../db'
import { inside, serveFile, viewUrl } from '../files'
import { badRequest, errorText, jsonBody } from '../http'

/** 款研（趋势选款工具）: a separate local app (github.com/jianyechina001-droid/-) that runs its own server, by
 * default on 127.0.0.1:4175. Its API is same-origin-locked so a browser can't read it cross-port; this server talks
 * to it instead (plain server-to-server HTTP has no CORS), and the frontend only ever calls this app's own /api/*.
 *
 * Every search and every product it finds is also copied into this app's own library (records in the db, pictures
 * under input/kuanyan), so past searches stay browsable and insertable even when 款研 is not running, its data is
 * reset, or the brand site drops the picture.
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
  status?: string
  createdAt?: string
  resultIds?: string[]
}

interface KuanyanBrand { id: string; name: string; enabled: boolean; groups: string[] }

const supportsGroup = (brand: KuanyanBrand, group: string) => brand.enabled && brand.groups.includes(group)

interface KuanyanJobSource { brandId: string; name: string; status: string }
interface KuanyanJob { id: string; status: string; sources: KuanyanJobSource[] }

export interface StoredItem { id: string; title: string; brand: string; group: string; season: string; material: string; url: string; image: string; savedAt: number }
export interface StoredSearch { id: string; query: string; group: string; season: string; status: string; createdAt: string; itemIds: string[] }
interface Library { searches: StoredSearch[]; items: Record<string, StoredItem> }

const LIBRARY = 'kuanyan.library'
const ID = /^[a-zA-Z0-9-]{1,80}$/
const IMAGE_RETRY_MS = 10 * 60_000
const IMAGE_WORKERS = 3

function imageExt(data: Buffer): string {
  if (data[0] === 0xff && data[1] === 0xd8) return '.jpg'
  if (data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return '.png'
  if (data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') return '.webp'
  if (data.toString('ascii', 0, 3) === 'GIF') return '.gif'
  return ''
}

export function kuanyanRoutes(app: Hono, ctx: Pick<Ctx, 'db' | 'paths'>) {
  const settings = (): KuanyanSettings => ({ baseUrl: 'http://127.0.0.1:4175', ...kvGet<Partial<KuanyanSettings>>(ctx.db, 'kuanyan', {}) })
  const library = () => kvGet<Library>(ctx.db, LIBRARY, { searches: [], items: {} })
  const imageDir = join(ctx.paths.input, 'kuanyan')
  const view = (item: StoredItem) => ({ ...item, image: item.image || `/api/kuanyan/image?id=${encodeURIComponent(item.id)}` })

  /** Merges 款研's current records into the library. Never removes anything: what was saved once stays. */
  const absorb = (records: KuanyanRecord[]) => {
    const lib = library()
    const now = Date.now()
    for (const r of records) {
      if (r.kind !== 'product' || !ID.test(r.id)) continue
      const old = lib.items[r.id]
      lib.items[r.id] = {
        id: r.id,
        title: r.title || old?.title || r.id,
        brand: r.brand ?? old?.brand ?? '',
        group: r.group ?? old?.group ?? '',
        season: r.season ?? old?.season ?? '',
        material: r.material ?? old?.material ?? '',
        url: r.url ?? old?.url ?? '',
        image: old?.image ?? '',
        savedAt: old?.savedAt ?? now,
      }
    }
    for (const r of records) {
      if (r.kind !== 'task') continue
      const found = (r.resultIds ?? []).filter((id) => lib.items[id])
      const old = lib.searches.find((s) => s.id === r.id)
      const next: StoredSearch = {
        id: r.id,
        query: r.title ?? old?.query ?? '',
        group: r.group ?? old?.group ?? '',
        season: r.season ?? old?.season ?? '',
        status: r.status ?? old?.status ?? '',
        createdAt: old?.createdAt ?? r.createdAt ?? new Date(now).toISOString(),
        itemIds: [...new Set([...(old?.itemIds ?? []), ...found])],
      }
      if (old) lib.searches[lib.searches.indexOf(old)] = next
      else lib.searches.push(next)
    }
    lib.searches.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    kvSet(ctx.db, LIBRARY, lib)
  }

  const inflight = new Map<string, Promise<string>>()
  const failedAt = new Map<string, number>()

  /** The item's picture as a local /api/view URL, downloading it through 款研 the first time. */
  const ensureImage = (id: string): Promise<string> => {
    const saved = library().items[id]?.image
    if (saved) return Promise.resolve(saved)
    let p = inflight.get(id)
    if (!p) {
      p = (async () => {
        const res = await fetch(`${settings().baseUrl}/api/image-download?id=${encodeURIComponent(id)}`, { signal: AbortSignal.timeout(30_000) })
        if (!res.ok) throw new Error(`款研返回 ${res.status}`)
        const data = Buffer.from(await res.arrayBuffer())
        const ext = imageExt(data)
        if (!ext) throw new Error('无法识别图片格式')
        mkdirSync(imageDir, { recursive: true })
        const dest = inside(imageDir, `${id}${ext}`)!
        const tmp = `${dest}.${newId(4)}.tmp`
        writeFileSync(tmp, data)
        renameSync(tmp, dest)
        const url = viewUrl({ filename: `${id}${ext}`, subfolder: 'kuanyan', type: 'input' })
        const lib = library()
        if (lib.items[id]) {
          lib.items[id].image = url
          kvSet(ctx.db, LIBRARY, lib)
        }
        failedAt.delete(id)
        return url
      })()
        .catch((e) => { failedAt.set(id, Date.now()); throw e })
        .finally(() => inflight.delete(id))
      inflight.set(id, p)
    }
    return p
  }

  let backfilling = false
  const backfill = async () => {
    if (backfilling) return
    backfilling = true
    try {
      const now = Date.now()
      const queue = Object.values(library().items)
        .filter((it) => !it.image && !inflight.has(it.id) && now - (failedAt.get(it.id) ?? 0) > IMAGE_RETRY_MS)
        .map((it) => it.id)
      await Promise.all(Array.from({ length: IMAGE_WORKERS }, async () => {
        for (let id = queue.shift(); id; id = queue.shift()) await ensureImage(id).catch(() => {})
      }))
    } catch {
      // the next listing tries again
    } finally {
      backfilling = false
    }
  }

  app.get('/api/kuanyan', (c) => c.json(settings()))
  app.put('/api/kuanyan', async (c) => {
    const body = await jsonBody(c)
    const next = { ...settings(), ...(typeof body.baseUrl === 'string' ? { baseUrl: body.baseUrl.trim() || 'http://127.0.0.1:4175' } : {}) }
    kvSet(ctx.db, 'kuanyan', next)
    return c.json(next)
  })

  /** The saved library (always), refreshed from 款研 first when it is running. */
  app.get('/api/kuanyan/records', async (c) => {
    let online = false
    let groups: string[] = []
    let seasons: string[] = []
    try {
      const res = await fetch(`${settings().baseUrl}/api/state`, { signal: AbortSignal.timeout(5000) })
      if (res.ok) {
        const data = (await res.json()) as { records?: KuanyanRecord[]; groups?: string[]; seasons?: string[]; brands?: KuanyanBrand[] }
        online = true
        absorb(data.records ?? [])
        groups = (data.groups ?? []).filter((group) => data.brands?.some((brand) => supportsGroup(brand, group)))
        seasons = data.seasons ?? []
        void backfill()
      }
    } catch {
      // offline: still serve what was saved before
    }
    const lib = library()
    const records = Object.values(lib.items).sort((a, b) => b.savedAt - a.savedAt).map(view)
    return c.json({ records, searches: lib.searches, groups, seasons, online })
  })

  /** Makes sure the pictures of these items are stored locally and returns their final URLs, for inserting into a canvas or the subject library. */
  app.post('/api/kuanyan/persist', async (c) => {
    const body = await jsonBody(c)
    const ids = Array.isArray(body.ids) ? body.ids.filter((id): id is string => typeof id === 'string' && ID.test(id)) : []
    await Promise.all(ids.map((id) => ensureImage(id).catch(() => '')))
    const items = library().items
    return c.json({ items: ids.filter((id) => items[id]).map((id) => view(items[id])) })
  })

  app.get('/api/kuanyan/image', async (c) => {
    const id = c.req.query('id') ?? ''
    if (!ID.test(id)) return c.json({ error: '无效款式编号' }, 400)
    try {
      const url = await ensureImage(id)
      const filename = new URL(url, 'http://local').searchParams.get('filename') ?? ''
      const path = inside(imageDir, filename)
      if (path && existsSync(path)) return serveFile(path, { 'Cache-Control': 'max-age=86400' }, c.req.raw)
    } catch {
      // not in the library yet (or the download failed): pass 款研's answer straight through
    }
    try {
      const res = await fetch(`${settings().baseUrl}/api/image-download?id=${encodeURIComponent(id)}`, { signal: AbortSignal.timeout(20000) })
      if (!res.ok) return c.json({ error: `款研返回 ${res.status}` }, 502)
      return new Response(await res.arrayBuffer(), { headers: { 'Content-Type': res.headers.get('Content-Type') ?? 'application/octet-stream', 'Cache-Control': 'max-age=86400' } })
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
