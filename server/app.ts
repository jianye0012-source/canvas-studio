import { existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { Hono } from 'hono'

import type { Ctx } from './context'
import { HttpError, errorText } from './http'
import { fileRoutes, inside, serveFile } from './files'
import { localGuard } from './guard'
import { libraryRoutes } from './routes/library'
import { assetRoutes } from './routes/assets'
import { channelRoutes } from './routes/channels'
import { galleryRoutes } from './routes/gallery'
import { kuanyanRoutes } from './routes/kuanyan'
import { ChannelStore } from './channels/store'
import type { Services } from './services'

/** Builds the HTTP app: API routes, then the built front ends with an SPA fallback. */
export function createApp(ctx: Ctx, services: Services) {
  const app = new Hono()

  // before every route: only this app's own pages, only sane project names, only JSON or multipart bodies
  app.use('*', localGuard())

  app.onError((err, c) => {
    if (err instanceof HttpError) return c.json({ error: err.message, ...err.extra }, err.status as 400)
    console.error('[server]', c.req.method, c.req.path, err)
    return c.json({ error: errorText(err) }, 500)
  })

  // the canvas calls its own routes both as /comfyreel/x and /api/comfyreel/x
  app.all('/api/comfyreel/*', (c) => {
    const url = new URL(c.req.url)
    url.pathname = url.pathname.slice(4)
    return app.fetch(new Request(url, c.req.raw))
  })

  app.get('/api/health', (c) => c.json({ ok: true, version: ctx.cfg.version, secretStorage: ctx.secrets.kind }))
  app.get('/api/system', (c) => c.json({ version: ctx.cfg.version, dataDir: ctx.paths.data, platform: process.platform, node: process.versions.node, electron: process.versions.electron ?? null, secretStorage: ctx.secrets.kind }))

  fileRoutes(app, ctx)
  libraryRoutes(app, ctx)
  assetRoutes(app, ctx)
  channelRoutes(app, ctx, services.channels)
  galleryRoutes(app, ctx)
  kuanyanRoutes(app, ctx)
  for (const register of services.routes) register(app)

  // an unknown API path is a 404 answer, not the app's HTML: clients parse the body as JSON
  app.all('/api/*', (c) => c.json({ error: 'not found' }, 404))
  app.all('/comfyreel/*', (c) => c.json({ error: 'not found' }, 404))

  const serveDist = (root: string | undefined, prefix: string) => {
    if (!root || !existsSync(root)) return
    app.get(`${prefix}*`, (c) => {
      let rel = 'index.html'
      try { rel = decodeURIComponent(c.req.path.slice(prefix.length)) || 'index.html' } catch { return c.json({ error: 'bad path' }, 400) }
      const file = inside(root, rel)
      if (file && existsSync(file) && statSync(file).isFile()) {
        const immutable = rel.startsWith('assets/')
        return serveFile(file, { 'Cache-Control': immutable ? 'max-age=31536000, immutable' : 'no-cache' }, c.req.raw)
      }
      if (/\.[a-z0-9]{2,5}$/i.test(rel)) return c.json({ error: 'not found' }, 404)
      return serveFile(join(root, 'index.html'), { 'Cache-Control': 'no-cache' })
    })
  }
  serveDist(ctx.cfg.webDir, '/')
  return app
}

export type { ChannelStore }
