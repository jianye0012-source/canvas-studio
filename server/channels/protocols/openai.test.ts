import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Conn, ImageRequest } from '../protocol'
import { openaiImage } from './openai'

const PNG_B64 = Buffer.from([137, 80, 78, 71]).toString('base64')

const conn = (options: Record<string, unknown> = {}): Conn => ({
  baseUrl: 'https://relay.example/v1',
  secret: { apiKey: 'k' },
  headers: {},
  options,
} as Conn)

const request = (): ImageRequest => ({ prompt: 'a red apple', width: 1024, height: 1024, images: [], count: 1 } as unknown as ImageRequest)

/** The relay answers the chat endpoint without an image, and explains itself on the images endpoint. */
function stub(t: { mock: { method: typeof import('node:test').mock.method } }, images: Response) {
  const calls: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string | URL) => {
    const u = String(url)
    calls.push(u)
    if (u.endsWith('/chat/completions')) return Response.json({ choices: [{ message: { role: 'assistant', content: null } }] })
    return images
  })
  return calls
}

test('a chat-routed image model falls back to the images endpoint and surfaces its refusal', async (t) => {
  const calls = stub(t, Response.json({ error: { message: '该模型未登记为生图模型', code: 'model_not_image_capable' } }, { status: 400 }))

  await assert.rejects(openaiImage(conn(), 'gemini-3-pro-image', request(), new AbortController().signal), /该模型未登记为生图模型/)
  assert.deepEqual(calls.map((u) => new URL(u).pathname), ['/v1/chat/completions', '/v1/images/generations'])
})

test('the fallback still produces the picture when the relay serves it through the images endpoint', async (t) => {
  stub(t, Response.json({ data: [{ b64_json: PNG_B64 }] }))

  const out = await openaiImage(conn(), 'gemini-3-pro-image', request(), new AbortController().signal)
  assert.equal(out.files.length, 1)
})

test('a connection pinned to chat keeps its own message instead of calling the images endpoint', async (t) => {
  const calls = stub(t, Response.json({ data: [{ b64_json: PNG_B64 }] }))

  await assert.rejects(openaiImage(conn({ imageVia: 'chat' }), 'gemini-3-pro-image', request(), new AbortController().signal), /请确认该模型支持图片输出/)
  assert.deepEqual(calls.map((u) => new URL(u).pathname), ['/v1/chat/completions'])
})
