import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { getRequestListener } from '@hono/node-server'

import { createApp } from './app'
import { makePaths, type ServerConfig } from './config'
import type { Ctx } from './context'
import { openDb } from './db'
import { Hub } from './hub'
import { setFfmpeg } from './media'
import { cleanupTemp } from './files'
import { originAllowed } from './guard'
import { fileSecretBox, type SecretBox } from './secrets'
import { createServices } from './services'
import { MODULES } from './modules'

export interface RunningServer {
  port: number
  origin: string
  ctx: Ctx
  close(): Promise<void>
}

/** Starts the local server: database, page socket, API and the built front ends. */
export async function startServer(cfg: ServerConfig, secrets?: SecretBox): Promise<RunningServer> {
  const paths = makePaths(cfg)
  setFfmpeg(cfg.ffmpeg)
  const db = openDb(paths.db)
  cleanupTemp(paths.temp)
  // finished task rows are only a log: a year of them should not be what makes opening the app slow
  try { db.prepare("DELETE FROM tasks WHERE created < ? AND status IN ('done','failed','cancelled')").run(Date.now() - 30 * 86400000) } catch { /* older databases without the table */ }
  const hub = new Hub()
  let origin = `http://${cfg.host}:${cfg.port}`
  const ctx: Ctx = { cfg, paths, db, hub, secrets: secrets ?? fileSecretBox(paths.data), origin: () => origin }
  const services = await createServices(ctx, MODULES)
  const app = createApp(ctx, services)

  const server: Server = createServer(getRequestListener(app.fetch))
  server.on('upgrade', (req, socket, head) => {
    // another site's page must not open a socket to the app and listen in on its events
    if (!originAllowed(req.headers.origin, req.headers.host)) { socket.destroy(); return }
    const path = (req.url ?? '').split('?')[0]
    if (path === '/ws') hub.handleUpgrade(req, socket, head)
    else if (services.upgrade?.(req, socket, head)) return
    else socket.destroy()
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(cfg.port, cfg.host, () => resolve())
  })
  const port = (server.address() as AddressInfo).port
  origin = `http://${cfg.host === '0.0.0.0' ? '127.0.0.1' : cfg.host}:${port}`
  console.log(`[canvas-studio] server on ${origin} (data: ${paths.data})`)
  return {
    port,
    origin,
    ctx,
    async close() {
      // stop the work first, so nothing writes to the database or the socket after they are gone
      for (const stop of services.stop) await stop()
      hub.close()
      const closed = new Promise<void>((r) => server.close(() => r()))
      server.closeIdleConnections()
      // a page that holds its socket open must not keep the process alive on quit
      const force = setTimeout(() => server.closeAllConnections(), 2000)
      force.unref?.()
      await closed
      clearTimeout(force)
      db.close()
    },
  }
}
