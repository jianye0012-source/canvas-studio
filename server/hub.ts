import type { IncomingMessage } from 'node:http'
import type { Duplex } from 'node:stream'
import { WebSocket, WebSocketServer } from 'ws'

type Listener = (clientId: string, msg: { type?: string; data?: unknown }) => void

/** The page's event socket at /ws: {type, data} JSON frames, addressed to one client id or to everyone. */
export class Hub {
  private wss = new WebSocketServer({ noServer: true })
  private sockets = new Map<string, Set<WebSocket>>()
  private listeners = new Set<Listener>()
  private closeListeners = new Set<(clientId: string) => void>()
  /** Whether each socket answered the last ping; a laptop that slept leaves the TCP side half open. */
  private alive = new Map<WebSocket, boolean>()
  private beat: ReturnType<typeof setInterval>

  constructor(heartbeatMs = 30_000) {
    this.beat = setInterval(() => this.checkAlive(), heartbeatMs)
    this.beat.unref?.()
  }

  private checkAlive() {
    for (const [ws, ok] of this.alive) {
      if (!ok) {
        this.alive.delete(ws)
        ws.terminate()
        continue
      }
      this.alive.set(ws, false)
      try { ws.ping() } catch { /* already closing */ }
    }
  }

  handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const clientId = url.searchParams.get('clientId') || `anon-${Math.random().toString(36).slice(2)}`
    this.wss.handleUpgrade(req, socket, head, (ws) => {
      if (!this.sockets.has(clientId)) this.sockets.set(clientId, new Set())
      this.sockets.get(clientId)!.add(ws)
      this.alive.set(ws, true)
      ws.on('pong', () => this.alive.set(ws, true))
      ws.send(JSON.stringify({ type: 'status', data: { sid: clientId, status: { exec_info: { queue_remaining: 0 } } } }))
      ws.on('message', (raw) => {
        let msg: { type?: string; data?: unknown }
        try { msg = JSON.parse(String(raw)) } catch { return }
        for (const l of this.listeners) l(clientId, msg)
      })
      ws.on('close', () => {
        this.alive.delete(ws)
        const set = this.sockets.get(clientId)
        set?.delete(ws)
        if (set && !set.size) {
          this.sockets.delete(clientId)
          for (const l of this.closeListeners) l(clientId)
        }
      })
    })
  }

  isLive(clientId: string) {
    const set = this.sockets.get(clientId)
    return !!set && [...set].some((ws) => ws.readyState === WebSocket.OPEN)
  }

  liveClients(): string[] {
    return [...this.sockets.keys()]
  }

  onMessage(l: Listener) {
    this.listeners.add(l)
    return () => this.listeners.delete(l)
  }

  onClose(l: (clientId: string) => void) {
    this.closeListeners.add(l)
    return () => this.closeListeners.delete(l)
  }

  /** Sends to one client id, or to every open page when none is given. */
  send(type: string, data: unknown, clientId?: string | null) {
    const frame = JSON.stringify({ type, data })
    const targets = clientId ? [this.sockets.get(clientId) ?? new Set<WebSocket>()] : [...this.sockets.values()]
    for (const set of targets) for (const ws of set) if (ws.readyState === ws.OPEN) ws.send(frame)
  }

  close() {
    clearInterval(this.beat)
    for (const set of this.sockets.values()) for (const ws of set) ws.close()
    this.alive.clear()
    this.wss.close()
  }
}
