import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Conn, MediaIn, RunCtl, VideoRequest } from '../protocol'
import { PROTOCOLS } from '../store'
import { inferKinds } from '../infer'
import { toumingren } from './toumingren'

const conn = (options: Record<string, unknown> = {}): Conn => ({ baseUrl: 'https://api.toumingren.xyz/v1', secret: { apiKey: 'k' }, headers: {}, options }) as Conn

const media = (name: string, remote: string | null = null): MediaIn => ({
  url: `/api/view?filename=${name}`,
  load: async () => ({ data: Buffer.from(name), mime: 'image/png' }),
  dataUrl: async () => `data:image/png;base64,${Buffer.from(name).toString('base64')}`,
  remoteUrl: () => remote,
})

const request = (extra: Partial<VideoRequest> = {}): VideoRequest => ({ prompt: '海边日落', mode: 't2v', images: [], videos: [], audios: [], width: 1280, height: 720, seconds: 5, ...extra } as VideoRequest)

const run = (): RunCtl => ({ signal: new AbortController().signal, progress: () => {}, remote: () => {} })

/** Records every call and answers /videos then a queued → in_progress → completed poll. */
function stub(t: { mock: { method: typeof import('node:test').mock.method } }, completed: Record<string, unknown> = { status: 'completed', progress: 100, url: 'https://cdn.example/v.mp4' }) {
  const calls: { url: string; init: any }[] = []
  let polls = 0
  t.mock.method(globalThis, 'fetch', async (url: string | URL, init: any = {}) => {
    const u = String(url)
    calls.push({ url: u, init })
    if (u.endsWith('/videos') && init.method === 'POST') return Response.json({ id: 'v1', status: 'queued', progress: 0 })
    polls++
    if (polls === 1) return Response.json({ id: 'v1', status: 'in_progress', progress: 40 })
    return Response.json(completed)
  })
  return calls
}

test('transparent video takes the JSON task API and returns the finished url', async (t) => {
  const calls = stub(t)
  const out = await toumingren.video!(conn({ pollMs: 1 }), 'seedance-2.5', request(), run())
  const post = calls.find((c) => c.url.endsWith('/videos') && c.init.method === 'POST')!
  const body = JSON.parse(post.init.body)
  assert.equal(body.model, 'seedance-2.5')
  assert.equal(body.prompt, '海边日落')
  assert.equal(body.seconds, 5)
  assert.equal(body.size, '1280x720')
  assert.equal(body.ratio, '16:9')
  assert.ok(post.init.headers['Idempotency-Key'], 'asks the gateway to dedupe a retried submit')
  assert.deepEqual(calls.map((c) => new URL(c.url).pathname).slice(0, 2), ['/v1/videos', '/v1/videos/v1'])
  assert.deepEqual(out.files, [{ url: 'https://cdn.example/v.mp4', ext: '.mp4' }])
})

test('frames travel as data URLs, reference videos must already be on the web', async (t) => {
  const calls = stub(t)
  await toumingren.video!(conn({ pollMs: 1 }), 'm', request({ mode: 'flf', images: [media('a.png'), media('b.png')] }), run())
  let body = JSON.parse(calls.find((c) => c.init.method === 'POST')!.init.body)
  assert.match(body.first_frame, /^data:image\/png;base64,/)
  assert.match(body.last_frame, /^data:image\/png;base64,/)

  const calls2 = stub(t)
  await toumingren.video!(conn({ pollMs: 1 }), 'm', request({ mode: 'ref', images: [media('c.png')] }), run())
  body = JSON.parse(calls2.find((c) => c.init.method === 'POST')!.init.body)
  assert.equal(body.reference_images.length, 1)

  await assert.rejects(toumingren.video!(conn({ pollMs: 1 }), 'm', request({ mode: 't2v', videos: [media('v.mp4', null)] }), run()), /参考视频需要公网/)
})

test('a failed task reports the gateway message, unsupported modes say so before spending', async (t) => {
  stub(t, { status: 'failed', error: { code: 'upstream_exhausted', message: '上游繁忙，请稍后重试' } })
  await assert.rejects(toumingren.video!(conn({ pollMs: 1 }), 'm', request(), run()), /上游繁忙/)

  await assert.rejects(toumingren.video!(conn(), 'm', request({ mode: 'edit' as never }), run()), /暂不支持/)
})

test('the channel is registered, and its video models are recognised', () => {
  assert.equal(PROTOCOLS.toumingren.label, '透明人')
  assert.equal(PROTOCOLS.toumingren.defaultBaseUrl, 'https://api.toumingren.xyz/v1')
  // the video models the gateway lists only by alias: the guess must still mark them as video
  assert.deepEqual(inferKinds('seedance-2.5'), ['video'])
  assert.deepEqual(inferKinds('happywan-1.0'), ['video'])
  assert.deepEqual(inferKinds('kling-4.5'), ['video'])
})
