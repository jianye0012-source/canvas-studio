import type { IncomingMessage } from 'node:http'
import type { Duplex } from 'node:stream'
import type { Hono } from 'hono'

import type { Ctx } from './context'
import { ChannelStore } from './channels/store'

/** Long-lived parts of the server that routes share. Later modules (tasks, agent, MCP) add their routes here. */
export interface Services {
  channels: ChannelStore
  routes: ((app: Hono) => void)[]
  stop: (() => void | Promise<void>)[]
  /** extra WebSocket endpoints (phone camera); returns true when it took the socket */
  upgrade?: (req: IncomingMessage, socket: Duplex, head: Buffer) => boolean
  [key: string]: unknown
}

export type ServiceModule = (ctx: Ctx, services: Services) => void | Promise<void>

export async function createServices(ctx: Ctx, modules: ServiceModule[]): Promise<Services> {
  const services: Services = { channels: new ChannelStore(ctx), routes: [], stop: [] }
  for (const mod of modules) await mod(ctx, services)
  return services
}
