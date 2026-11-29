import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { getRequestListener } from '@hono/node-server'

import { createApp } from './app'
import { makePaths, type ServerConfig } from './config'
import type { Ctx } from './context'
import { openDb } from './db'
import { Hub } from './hub'
import { setFfmpeg } from './media'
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
  const hub = new Hub()
  let origin = `http://${cfg.host}:${cfg.port}`
  const ctx: Ctx = { cfg, paths, db, hub, secrets: secrets ?? fileSecretBox(paths.data), origin: () => origin }
  const services = await createServices(ctx, MODULES)
  const app = createApp(ctx, services)

  const server: Server = createServer(getRequestListener(app.fetch))
  server.on('upgrade', (req, socket, head) => {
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
      for (const stop of services.stop) await stop()
      hub.close()
      await new Promise<void>((r) => server.close(() => r()))
      db.close()
    },
  }
}
