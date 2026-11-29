import { uuid } from '../id'
import { parseFrame } from './binary'

type Handler = (data: any) => void

const handlers = new Map<string, Set<Handler>>()
const RETRY_MS = 2000
let socket: WebSocket | null = null
let retry: ReturnType<typeof setTimeout> | undefined

const CLIENT_KEY = 'comfyreel.clientId'

/** pseudo event for binary latent preview frames, data is a Preview */
export const PREVIEW = 'b_preview'

function clientId(): string {
  try {
    const id = sessionStorage.getItem(CLIENT_KEY) ?? uuid()
    sessionStorage.setItem(CLIENT_KEY, id)
    return id
  } catch {
    return uuid()
  }
}

/** This tab's ComfyUI client id; ComfyUI sends a job's events only to the socket of the id that queued it. */
export let CLIENT_ID = clientId()

/**
 * A duplicated tab inherits sessionStorage and with it the client id, and ComfyUI then sends that id's events only to the newer
 * socket. Each tab holds a lock on its id while it lives; a tab that finds its id held takes a new one.
 */
async function claimId(): Promise<void> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks
  if (!locks) return
  for (let tries = 0; tries < 3; tries++) {
    const held = await new Promise<boolean>((resolve) => {
      void locks.request(`comfyreel-client-${CLIENT_ID}`, { ifAvailable: true }, (lock) => {
        resolve(!lock)
        return lock ? new Promise<void>(() => {}) : undefined
      })
    })
    if (!held) return
    CLIENT_ID = uuid()
    try { sessionStorage.setItem(CLIENT_KEY, CLIENT_ID) } catch { /* private mode */ }
  }
}

/** Resolves once this tab owns its client id; queue jobs and open the socket after it. */
export const clientReady = claimId().catch(() => {})

function connect() {
  clearTimeout(retry)
  if (!socket) void clientReady.then(open)
}

function open() {
  if (socket || [...handlers.values()].every((set) => !set.size)) return
  const url = new URL('/ws', location.href)
  url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
  url.searchParams.set('clientId', CLIENT_ID)
  socket = new WebSocket(url)
  socket.binaryType = 'arraybuffer'
  // must be the first message: asks ComfyUI to tag latent previews with their prompt id
  socket.onopen = () => socket?.send(JSON.stringify({ type: 'feature_flags', data: { supports_preview_metadata: true } }))
  socket.onmessage = (e) => {
    if (e.data instanceof ArrayBuffer) {
      const preview = parseFrame(e.data)
      if (preview) for (const h of handlers.get(PREVIEW) ?? []) h(preview)
      return
    }
    if (typeof e.data !== 'string') return
    let msg: { type?: string; data?: unknown }
    try { msg = JSON.parse(e.data) } catch { return }
    for (const h of handlers.get(msg.type ?? '') ?? []) h(msg.data)
  }
  socket.onclose = () => {
    socket = null
    retry = setTimeout(connect, RETRY_MS)
  }
}

function disconnect() {
  clearTimeout(retry)
  if (!socket) return
  socket.onclose = null
  socket.close()
  socket = null
}

export const socketState = () => socket?.readyState ?? WebSocket.CLOSED

export function onComfyEvent(type: string, handler: Handler): () => void {
  if (!socket) connect()
  if (!handlers.has(type)) handlers.set(type, new Set())
  handlers.get(type)!.add(handler)
  return () => {
    handlers.get(type)!.delete(handler)
    if ([...handlers.values()].every((set) => !set.size)) disconnect()
  }
}
