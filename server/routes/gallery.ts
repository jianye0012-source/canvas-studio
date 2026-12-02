import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { Hono } from 'hono'

import type { Ctx } from '../context'
import { kvSet } from '../db'
import { serveFile, viewUrl } from '../files'
import { galleryCache, galleryFile, galleryRel, gallerySettings, MIRRORS } from '../galleryFiles'
import { badRequest, errorText, jsonBody, notFound } from '../http'

/** The 角色造型 gallery (anhao/ai-pose-gallery-zh); see ../galleryFiles for where each file comes from. */
export function galleryRoutes(app: Hono, ctx: Ctx) {
  const serve = async (c: any) => {
    const rel = galleryRel(c.req.path)
    if (!rel) throw notFound()
    try {
      return serveFile(await galleryFile(ctx, rel), { 'Cache-Control': 'max-age=86400' }, c.req.raw)
    } catch (e) {
      return c.json({ error: `图库文件下载失败：${errorText(e)}` }, 502)
    }
  }
  for (const prefix of ['/data/*', '/img/*', '/thumbs/*']) app.get(prefix, serve)

  /** Copies a gallery picture into this app's own files (the original when it can be had, else the shipped thumbnail) and
   * returns its /api/view URL, so a canvas node holding it reads like any uploaded image: as a generation reference too,
   * and without the gallery or a network. */
  app.post('/api/gallery/import', async (c) => {
    const body = await jsonBody(c)
    const tries = [body.image, body.thumb].filter((v): v is string => typeof v === 'string').map(galleryRel).filter((v): v is string => !!v)
    if (!tries.length) throw badRequest('缺少图库图片地址')
    let last = ''
    for (const rel of tries) {
      try {
        const from = await galleryFile(ctx, rel)
        const name = rel.replace(/\//g, '_')
        const dir = join(ctx.paths.input, 'gallery')
        mkdirSync(dir, { recursive: true })
        if (!existsSync(join(dir, name))) copyFileSync(from, join(dir, name))
        return c.json({ url: viewUrl({ filename: name, subfolder: 'gallery', type: 'input' }), original: rel === galleryRel(String(body.image ?? '')) })
      } catch (e) {
        last = errorText(e)
      }
    }
    return c.json({ error: `图库图片读取失败：${last}` }, 502)
  })

  const size = (dir: string): number => {
    if (!existsSync(dir)) return 0
    let total = 0
    for (const f of readdirSync(dir, { withFileTypes: true })) total += f.isDirectory() ? size(join(dir, f.name)) : statSync(join(dir, f.name)).size
    return total
  }
  app.get('/api/gallery', (c) => c.json({ ...gallerySettings(ctx), mirrors: MIRRORS, cacheBytes: size(galleryCache(ctx)), cacheDir: galleryCache(ctx) }))
  app.put('/api/gallery', async (c) => {
    const body = await jsonBody(c)
    const next = { ...gallerySettings(ctx), ...(typeof body.dir === 'string' ? { dir: body.dir.trim() } : {}), ...(typeof body.source === 'string' ? { source: body.source.trim() } : {}) }
    kvSet(ctx.db, 'gallery', next)
    return c.json(next)
  })
}
