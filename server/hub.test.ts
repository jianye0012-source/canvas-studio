import assert from 'node:assert/strict'
import { createServer, type Server } from 'node:http'
import net from 'node:net'
import { once } from 'node:events'
import { test } from 'node:test'
import { WebSocket } from 'ws'

import { Hub } from './hub'

/** A real WebSocket server over the hub, so sockets can be opened and dropped like a page's. */
async function serve(t: { after: (fn: () => void) => void }, hub: Hub) {
  const server: Server = createServer()
  server.on('upgrade', (req, socket, head) => {
    if (req.headers.origin && req.headers.origin !== 'http://127.0.0.1') { socket.destroy(); return }
    hub.handleUpgrade(req, socket, head)
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  t.after(() => { hub.close(); server.closeAllConnections(); server.close() })
  const address = server.address()
  return `ws://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

test('a socket that stops answering pings is dropped, a live one is kept', async (t) => {
  const hub = new Hub(40)
  const url = await serve(t, hub)

  // a page that never answers: handshake by hand, then ignore every frame
  const raw = net.connect(Number(new URL(url).port), '127.0.0.1')
  await once(raw, 'connect')
  raw.write(`GET /ws?clientId=dead HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n`)
  await once(raw, 'data')
  assert.equal(hub.isLive('dead'), true)
  await once(raw, 'close')
  assert.equal(hub.isLive('dead'), false)

  // a normal client answers pings and stays connected across several heartbeats
  const client = new WebSocket(`${url}/ws?clientId=live`)
  await once(client, 'open')
  await sleep(150)
  assert.equal(hub.isLive('live'), true)
  const got: string[] = []
  client.on('message', (raw) => got.push(String(raw)))
  hub.send('hello', { ok: true })
  await sleep(50)
  assert.ok(got.some((m) => m.includes('hello')))
  client.close()
  await once(client, 'close')
  await sleep(50)
  assert.equal(hub.isLive('live'), false)
})

test('a socket from another site is refused, and sending to nobody is harmless', async (t) => {
  const hub = new Hub(1000)
  const url = await serve(t, hub)
  const bad = new WebSocket(`${url}/ws?clientId=evil`, { origin: 'https://evil.example' })
  const failed = await once(bad, 'error').then(() => true, () => true)
  assert.equal(failed, true)
  assert.equal(hub.isLive('evil'), false)
  hub.send('hello', {}) // no sockets: must not throw
  assert.equal(hub.liveClients().includes('evil'), false)
})
