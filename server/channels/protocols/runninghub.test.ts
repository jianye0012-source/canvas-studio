import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Conn, ImageRequest, MediaIn, RunCtl, VideoRequest } from '../protocol'
import { fitSize, kindsOfPath, runninghub, specOf } from './runninghub'

const conn = (options: Record<string, unknown> = {}): Conn => ({
  baseUrl: 'https://www.runninghub.cn/openapi/v2',
  secret: { apiKey: 'k' },
  headers: {},
  options,
})

const run = (): RunCtl => ({ signal: new AbortController().signal, progress() {}, remote() {} } as unknown as RunCtl)

const local = (): MediaIn => ({
  url: '/api/view?filename=a.png',
  remoteUrl: () => null,
  load: async () => ({ data: Buffer.from([1, 2, 3]), mime: 'image/png' }),
  dataUrl: async () => 'data:image/png;base64,AQID',
})
const remote = (url: string): MediaIn => ({ url, remoteUrl: () => url, load: async () => ({ data: Buffer.alloc(0), mime: 'image/png' }), dataUrl: async () => '' })

const imageReq = (over: Partial<ImageRequest> = {}): ImageRequest =>
  ({ prompt: '一只猫', images: [], width: 1024, height: 1024, count: 1, ...over }) as ImageRequest

/** Records every call and answers from a scripted queue. */
function server(t: { mock: { method: typeof import('node:test').mock.method } }, replies: Record<string, unknown[]>) {
  const calls: { url: string; body: any; headers: Record<string, string> }[] = []
  const queues = Object.fromEntries(Object.entries(replies).map(([k, v]) => [k, [...v]]))
  t.mock.method(globalThis, 'fetch', async (url: string | URL, init: any) => {
    const u = String(url)
    const key = Object.keys(queues).find((k) => u.endsWith(k))
    const isForm = typeof init?.body !== 'string'
    calls.push({ url: u, body: isForm ? '[form]' : JSON.parse(init.body), headers: init?.headers ?? {} })
    if (!key || !queues[key].length) return new Response('not scripted: ' + u, { status: 500 })
    return Response.json(queues[key].shift())
  })
  return calls
}

test('a picture task posts to the model path, polls, and returns the result', async (t) => {
  const calls = server(t, {
    'seedream-v4.7/text-to-image': [{ taskId: 'T1', status: 'RUNNING', results: null }],
    '/query': [
      { taskId: 'T1', status: 'RUNNING', results: null },
      { taskId: 'T1', status: 'SUCCESS', results: [{ url: 'https://cos.example/out.jpg', outputType: 'jpg' }] },
    ],
  })

  const out = await runninghub.image!(conn(), 'seedream-v4.7/text-to-image', imageReq(), run())

  assert.deepEqual(out.files, [{ url: 'https://cos.example/out.jpg', ext: '.jpg' }])
  assert.equal(calls[0].url, 'https://www.runninghub.cn/openapi/v2/seedream-v4.7/text-to-image')
  assert.equal(calls[0].headers.Authorization, 'Bearer k')
  assert.deepEqual(calls[0].body, { prompt: '一只猫', width: 1024, height: 1024 })
  assert.equal(calls.at(-1)!.url, 'https://www.runninghub.cn/openapi/v2/query')
  assert.deepEqual(calls.at(-1)!.body, { taskId: 'T1' })
})

test('local pictures are uploaded first, http ones are passed through', async (t) => {
  const calls = server(t, {
    '/media/upload/binary': [{ code: 0, message: 'success', data: { download_url: 'https://cos.example/in.png' } }],
    'seedream-v4.7/image-to-image': [{ taskId: 'T2', status: 'SUCCESS', results: [{ url: 'https://cos.example/o.png', outputType: 'png' }] }],
  })

  await runninghub.image!(conn(), 'seedream-v4.7/image-to-image', imageReq({ images: [local(), remote('https://pic.example/b.png')] }), run())

  assert.ok(calls[0].url.endsWith('/media/upload/binary'), '本地图先走上传')
  const submit = calls.find((c) => c.url.endsWith('image-to-image'))!
  assert.deepEqual(submit.body.imageUrls, ['https://cos.example/in.png', 'https://pic.example/b.png'])
})

test('a failed task reports the provider message', async (t) => {
  server(t, {
    'seedream-v5-flash/text-to-image': [{ taskId: 'T3', status: 'RUNNING' }],
    '/query': [{ taskId: 'T3', status: 'FAILED', errorCode: '1000', errorMessage: '内容不合规' }],
  })

  await assert.rejects(runninghub.image!(conn(), 'seedream-v5-flash/text-to-image', imageReq(), run()), /内容不合规/)
})

test('a reply without a taskId points at the model path', async (t) => {
  server(t, { 'made-up/path': [{ errorMessage: '' }] })
  await assert.rejects(runninghub.image!(conn(), 'made-up/path', imageReq(), run()), /taskId|模型路径/)
})

test("a model's extra parameters ride along with the known ones", async (t) => {
  const calls = server(t, {
    'rhart-video/sparkvideo-2.0-fast/multimodal-video': [{ taskId: 'T4', status: 'SUCCESS', results: [{ url: 'https://cos.example/v.mp4', outputType: 'mp4' }] }],
  })

  const req = { prompt: '走路', mode: 'i2v', images: [], videos: [], audios: [], width: 1280, height: 720, seconds: 5, ratio: '16:9', sound: true } as unknown as VideoRequest
  await runninghub.video!(conn({ params: { realPersonMode: true, resolution: '1080p' } }), 'rhart-video/sparkvideo-2.0-fast/multimodal-video', req, run())

  assert.deepEqual(calls[0].body, { prompt: '走路', duration: '5', ratio: '16:9', generateAudio: true, realPersonMode: true, resolution: '1080p' })
})

test('the endpoint path says what a model does', () => {
  assert.deepEqual(kindsOfPath('seedream-v4.7/text-to-image'), ['image'])
  assert.deepEqual(kindsOfPath('seedream-v4.7/image-to-image'), ['image', 'image-edit'])
  assert.deepEqual(kindsOfPath('rhart-video/sparkvideo-2.0-fast/multimodal-video'), ['video'])
  assert.deepEqual(kindsOfPath('kling/image-to-video'), ['video'])
  assert.deepEqual(kindsOfPath('minimax/speech-2.6-hd'), ['speech'])
  assert.deepEqual(kindsOfPath('mureka/v9-song'), ['music'])
})

test('a missing key is refused before any request', async (t) => {
  server(t, {})
  await assert.rejects(
    runninghub.image!({ ...conn(), secret: {} }, 'seedream-v5-flash/text-to-image', imageReq(), run()),
    /企业级-共享 Key|API Key/,
  )
})

test('the canvas ratio survives: size is sent, resolution is not', async (t) => {
  const calls = server(t, {
    'seedream-v5.5/image-to-image': [{ taskId: 'T5', status: 'SUCCESS', results: [{ url: 'https://cos.example/o.png', outputType: 'png' }] }],
    '/media/upload/binary': [{ code: 0, data: { download_url: 'https://cos.example/in.png' } }],
  })

  // 16:9 at a size whose area is below RunningHub's minimum
  await runninghub.image!(conn(), 'seedream-v5.5/image-to-image',
    imageReq({ width: 640, height: 360, resolution: '2K', images: [local()] }), run())

  const body = calls.find((c) => c.url.endsWith('image-to-image'))!.body
  assert.equal(body.resolution, undefined, 'resolution 会覆盖宽高，不能发')
  assert.ok(Math.abs(body.width / body.height - 16 / 9) < 0.02, '比例要保住')
  assert.ok(body.width * body.height >= 921600, '面积要够')
})

test('a transparent background asks for png', async (t) => {
  const calls = server(t, { 'seedream-v5-flash/text-to-image': [{ taskId: 'T6', status: 'SUCCESS', results: [{ url: 'https://c/o.png', outputType: 'png' }] }] })
  await runninghub.image!(conn(), 'seedream-v5-flash/text-to-image', imageReq({ background: 'transparent' }), run())
  assert.equal(calls[0].body.background, 'transparent')
  assert.equal(calls[0].body.outputFormat, 'png')
})

test('sizes are pulled into the range RunningHub accepts', () => {
  for (const [w, h] of [[640, 360], [1024, 1024], [8000, 8000], [4096, 256], [100, 100]] as [number, number][]) {
    const [W, H] = fitSize(w, h)
    assert.ok(W >= 240 && W <= 11520 && H >= 240 && H <= 11520, `${w}x${h} → ${W}x${H} 边长越界`)
    assert.ok(W * H >= 921600 && W * H <= 8294400, `${w}x${h} → ${W}x${H} 面积越界`)
  }
  const [w16, h16] = fitSize(1920, 1080)
  assert.ok(Math.abs(w16 / h16 - 16 / 9) < 0.02, '常见比例不该被改掉')
})

test('each endpoint gets the field names its own docs use', async (t) => {
  // 可灵图生视频要 firstImageUrl + aspectRatio，seedream 图生图要 imageUrls + width/height
  const calls = server(t, {
    'kling-video-o1/image-to-video': [{ taskId: 'K1', status: 'SUCCESS', results: [{ url: 'https://c/v.mp4', outputType: 'mp4' }] }],
    '/media/upload/binary': [{ code: 0, data: { download_url: 'https://cos.example/in.png' } }],
  })

  const req = { prompt: '走路', mode: 'i2v', images: [local()], videos: [], audios: [], width: 1080, height: 1920, seconds: 5 } as unknown as VideoRequest
  await runninghub.video!(conn(), 'kling-video-o1/image-to-video', req, run())

  const body = calls.find((c) => c.url.endsWith('image-to-video'))!.body
  assert.equal(body.firstImageUrl, 'https://cos.example/in.png', '可灵用单数 firstImageUrl')
  assert.equal(body.imageUrls, undefined, '不该发 imageUrls')
  assert.equal(body.aspectRatio, '9:16', '可灵用 aspectRatio，且要贴近画布比例')
  assert.equal(body.ratio, undefined)
})

test('the catalog knows what the shipped models are', () => {
  const seedream = specOf('seedream-v5.5/image-to-image')
  assert.equal(seedream.img, 'imageUrls')
  assert.equal(seedream.ar, 'wh')

  const kling = specOf('kling-video-o1/image-to-video')
  assert.equal(kling.img, 'firstImageUrl')
  assert.equal(kling.ar, 'aspectRatio')

  // 目录里没有的路径仍能用，退回最常见的写法
  const unknown = specOf('brand-new/image-to-video')
  assert.equal(unknown.k, 'video')
  assert.equal(unknown.ar, 'aspectRatio')

  assert.deepEqual(kindsOfPath('seedream-v5.5/image-to-image'), ['image', 'image-edit'])
  assert.deepEqual(kindsOfPath('kling-video-o1/image-to-video'), ['video'])
})

test('open-weight and LoRA endpoints are left out of the list', async () => {
  const ids = (await runninghub.listModels({} as never)).map((m) => m.id)
  assert.ok(ids.length > 300, '目录应覆盖几百个模型')
  assert.ok(ids.includes('seedream-v5.5/image-to-image'))
  assert.ok(!ids.some((i) => /lora|z-image|\bflux|krea/i.test(i)), '开源权重与 LoRA 工作流不进列表')
})

test('every shipped model gets the required fields its docs list', async () => {
  // 必填字段分三类：画布会发的、目录里带默认值的、以及由连入素材提供的媒体字段
  const required: Record<string, string[]> = JSON.parse(
    await import('node:fs/promises').then((fs) => fs.readFile(new URL('./runninghub-required.json', import.meta.url), 'utf8')),
  )
  const SENT = new Set(['prompt', 'width', 'height', 'aspectRatio', 'ratio', 'size', 'duration', 'resolution',
    'imageUrl', 'imageUrls', 'firstImageUrl', 'lastImageUrl', 'videoUrl', 'videoUrls', 'audioUrl', 'audioUrls',
    'negativePrompt', 'seed', 'generateAudio', 'sound', 'background', 'outputFormat', 'text', 'voiceId', 'speed'])
  const media = /(Url|Urls|image|video|audio)$/i

  const gaps: string[] = []
  for (const [path, reqs] of Object.entries(required)) {
    const spec = specOf(path)
    for (const r of reqs) {
      if (SENT.has(r) || media.test(r)) continue
      if (spec.fix && r in spec.fix) continue
      if (spec.alttext === r) continue            // 提示词的另一种拼法
      if (spec.needs?.includes(r)) continue       // 只有用户知道的值，调用前会提示填
      gaps.push(`${path} 缺 ${r}`)
    }
  }
  assert.deepEqual(gaps, [], `这些端点的必填字段没人提供：\n${gaps.slice(0, 20).join('\n')}`)
})

test('a value only the user has is asked for before a call is spent', async (t) => {
  const calls = server(t, { 'bytedance/doubao-seed-icl-2.0': [{ taskId: 'X', status: 'SUCCESS', results: [{ url: 'https://c/a.mp3' }] }] })

  await assert.rejects(
    runninghub.speech!(conn(), 'bytedance/doubao-seed-icl-2.0', { text: '你好' } as never, run()),
    /还需要 speaker/,
  )
  assert.equal(calls.length, 0, '不该白跑一次请求')

  // 在「额外参数」里填上就能过
  await runninghub.speech!(conn({ params: { speaker: 'S_abc' } }), 'bytedance/doubao-seed-icl-2.0', { text: '你好' } as never, run())
  assert.equal(calls[0].body.speaker, 'S_abc')
})
