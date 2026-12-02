import { existsSync, mkdirSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Hono } from 'hono'

import type { Ctx } from '../context'
import { kvGet, kvSet, newId } from '../db'
import { inside, serveFile } from '../files'
import { errorText, jsonBody, notFound } from '../http'

/**
 * The 角色造型 gallery (anhao/ai-pose-gallery-zh): its data and thumbnails ship with the app under gallery/ (see
 * scripts/sync-gallery.mjs); the full-size originals (about 1.1 GB, the original authors' work for non-commercial use) do not.
 * Each file is taken from a local copy of the repository when the user points to one, else the shipped copy, else downloaded
 * once from a mirror into the cache.
 */
const REPO = 'anhao/ai-pose-gallery-zh'
export const MIRRORS = [
  // jsdelivr's main edge sometimes 301s to raw.githubusercontent.com for files it hasn't cached yet (a GitHub pull-through
  // cold start), and that host is unreachable for a lot of this app's Chinese users; its other edges are independently
  // cached and usually serve the same file directly, so try them before falling back to GitHub itself.
  `https://cdn.jsdelivr.net/gh/${REPO}@main/`,
  `https://testingcf.jsdelivr.net/gh/${REPO}@main/`,
  `https://gcore.jsdelivr.net/gh/${REPO}@main/`,
  `https://raw.githubusercontent.com/${REPO}/main/`,
]

interface GallerySettings { dir: string; source: string }

export function galleryRoutes(app: Hono, ctx: Ctx) {
  const settings = (): GallerySettings => ({ dir: '', source: '', ...kvGet<Partial<GallerySettings>>(ctx.db, 'gallery', {}) })
  const cacheRoot = join(ctx.paths.cache, 'gallery')
  const inflight = new Map<string, Promise<string>>()

  const fetchOnce = (rel: string) => {
    let p = inflight.get(rel)
    if (!p) {
      p = (async () => {
        const s = settings()
        const bases = [s.source, ...MIRRORS].filter(Boolean).map((b) => (b.endsWith('/') ? b : `${b}/`))
        let last = ''
        for (const base of bases) {
          try {
            const res = await fetch(base + rel.split('/').map(encodeURIComponent).join('/'), { signal: AbortSignal.timeout(60_000) })
            if (!res.ok) { last = `${res.status} ${base}`; continue }
            const data = Buffer.from(await res.arrayBuffer())
            const dest = inside(cacheRoot, rel)!
            mkdirSync(dirname(dest), { recursive: true })
            const tmp = `${dest}.${newId(4)}.tmp`
            writeFileSync(tmp, data)
            renameSync(tmp, dest)
            return dest
          } catch (e) {
            last = errorText(e)
          }
        }
        throw new Error(last || 'no mirror answered')
      })().finally(() => inflight.delete(rel))
      inflight.set(rel, p)
    }
    return p
  }

  const serve = async (c: any) => {
    const rel = decodeURIComponent(c.req.path.slice(1))
    if (rel.includes('..')) throw notFound()
    const s = settings()
    for (const root of [s.dir, ctx.paths.gallery]) {
      const local = root ? inside(root, rel) : null
      if (local && existsSync(local) && statSync(local).isFile()) return serveFile(local, { 'Cache-Control': 'max-age=86400' }, c.req.raw)
    }
    const cached = inside(cacheRoot, rel)
    if (!cached) throw notFound()
    if (existsSync(cached)) return serveFile(cached, { 'Cache-Control': 'max-age=86400' }, c.req.raw)
    try {
      return serveFile(await fetchOnce(rel), { 'Cache-Control': 'max-age=86400' }, c.req.raw)
    } catch (e) {
      return c.json({ error: `图库文件下载失败：${errorText(e)}` }, 502)
    }
  }
  for (const prefix of ['/data/*', '/img/*', '/thumbs/*']) app.get(prefix, serve)

  const size = (dir: string): number => {
    if (!existsSync(dir)) return 0
    let total = 0
    for (const f of readdirSync(dir, { withFileTypes: true })) total += f.isDirectory() ? size(join(dir, f.name)) : statSync(join(dir, f.name)).size
    return total
  }
  app.get('/api/gallery', (c) => c.json({ ...settings(), mirrors: MIRRORS, cacheBytes: size(cacheRoot), cacheDir: cacheRoot }))
  app.put('/api/gallery', async (c) => {
    const body = await jsonBody(c)
    const next = { ...settings(), ...(typeof body.dir === 'string' ? { dir: body.dir.trim() } : {}), ...(typeof body.source === 'string' ? { source: body.source.trim() } : {}) }
    kvSet(ctx.db, 'gallery', next)
    return c.json(next)
  })
}
