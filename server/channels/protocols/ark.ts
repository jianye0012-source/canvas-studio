import { ApiError, jsonInit, nearestRatio, pickDuration, poll, requestJson, trimBase, type Conn, type GenFile, type Protocol } from '../protocol'
import type { FetchedModel } from '../types'
import { inferKinds } from '../infer'
import { authHeaders, listOpenAiModels, openaiChat } from './openai'

/** Volcengine Ark (火山方舟): Doubao chat, Seedream images, Seedance videos. */
const PRESETS: FetchedModel[] = [
  { id: 'doubao-seed-1-6-250615', label: '豆包 Seed 1.6', kinds: ['text', 'vision'] },
  { id: 'doubao-seed-1-6-flash-250828', label: '豆包 Seed 1.6 Flash', kinds: ['text', 'vision'] },
  { id: 'doubao-seed-1-6-thinking-250715', label: '豆包 Seed 1.6 Thinking', kinds: ['text', 'vision'] },
  { id: 'deepseek-v3-1-250821', label: 'DeepSeek V3.1', kinds: ['text'] },
  { id: 'kimi-k2-250905', label: 'Kimi K2', kinds: ['text'] },
  { id: 'doubao-seedream-4-5-251128', label: 'Seedream 4.5', kinds: ['image', 'image-edit'] },
  { id: 'doubao-seedream-4-0-250828', label: 'Seedream 4.0', kinds: ['image', 'image-edit'] },
  { id: 'doubao-seedream-3-0-t2i-250415', label: 'Seedream 3.0 文生图', kinds: ['image'] },
  { id: 'doubao-seededit-3-0-i2i-250628', label: 'SeedEdit 3.0 图生图', kinds: ['image-edit'] },
  { id: 'doubao-seedance-1-5-pro-251215', label: 'Seedance 1.5 Pro（有声）', kinds: ['video'] },
  { id: 'doubao-seedance-1-0-pro-250528', label: 'Seedance 1.0 Pro', kinds: ['video'] },
  { id: 'doubao-seedance-1-0-pro-fast-251015', label: 'Seedance 1.0 Pro Fast', kinds: ['video'] },
  { id: 'doubao-seedance-1-0-lite-t2v-250428', label: 'Seedance 1.0 Lite 文生视频', kinds: ['video'] },
  { id: 'doubao-seedance-1-0-lite-i2v-250428', label: 'Seedance 1.0 Lite 图生视频（支持参考图）', kinds: ['video'] },
]

const VIDEO_RATIOS = ['16:9', '4:3', '1:1', '3:4', '9:16', '21:9']

function seedreamSize(model: string, w: number, h: number, resolution?: string) {
  if (/seedream-[45]/.test(model)) {
    if (resolution && ['1K', '2K', '4K'].includes(resolution)) {
      const area = { '1K': 1024 ** 2, '2K': 2048 ** 2, '4K': 4096 ** 2 }[resolution]!
      const s = Math.sqrt(area / (w * h))
      return `${Math.round(w * s / 16) * 16}x${Math.round(h * s / 16) * 16}`
    }
    const s = Math.max(1, Math.sqrt((2048 * 2048) / (w * h)))
    return `${Math.round(w * s / 16) * 16}x${Math.round(h * s / 16) * 16}`
  }
  const s = Math.sqrt((1024 * 1024) / (w * h))
  return `${Math.min(2048, Math.round(w * s / 16) * 16)}x${Math.min(2048, Math.round(h * s / 16) * 16)}`
}

async function images(c: Conn, model: string, req: Parameters<NonNullable<Protocol['image']>>[2], signal: AbortSignal): Promise<GenFile[]> {
  const base = trimBase(c.baseUrl)
  const seededit = /seededit/.test(model)
  const body: Record<string, unknown> = { model, prompt: req.prompt, response_format: 'b64_json', watermark: false }
  if (req.seed !== undefined && req.seed >= 0) body.seed = req.seed
  if (seededit) {
    if (!req.images[0]) throw new ApiError('SeedEdit 需要一张输入图片')
    body.image = await req.images[0].dataUrl()
    body.size = 'adaptive'
  } else {
    body.size = seedreamSize(model, req.width, req.height, req.resolution)
    if (req.images.length) {
      if (!/seedream-[45]/.test(model)) throw new ApiError('该模型不支持参考图，请改用 Seedream 4.0 以上或 SeedEdit')
      body.image = await Promise.all(req.images.slice(0, 10).map((im) => im.dataUrl()))
    }
  }
  const multi = /seedream-[45]/.test(model) && req.count > 1
  if (multi) Object.assign(body, { sequential_image_generation: 'auto', sequential_image_generation_options: { max_images: Math.min(4, req.count) } })
  const files: GenFile[] = []
  const rounds = multi ? 1 : Math.max(1, req.count)
  for (let i = 0; i < rounds; i++) {
    const data = await requestJson(`${base}/images/generations`, { ...jsonInit('POST', body, authHeaders(c), signal), timeout: 600_000 })
    for (const d of data.data ?? []) {
      if (d.b64_json) files.push({ data: Buffer.from(d.b64_json, 'base64'), ext: '.jpg' })
      else if (d.url) files.push({ url: d.url, ext: '.jpg' })
    }
  }
  if (!files.length) throw new ApiError('没有返回图片')
  return files
}

export const ark: Protocol = {
  id: 'ark',
  label: '火山方舟（豆包 / Seedream / Seedance）',
  defaultBaseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
  baseHint: '默认 https://ark.cn-beijing.volces.com/api/v3；模型 ID 也可以填推理接入点 ep-xxxx',
  keyFields: ['apiKey'],
  presets: PRESETS,
  async listModels(c) {
    const base = trimBase(c.baseUrl)
    try {
      const listed = await listOpenAiModels(base, authHeaders(c))
      if (listed.length) return listed.map((m) => ({ ...m, kinds: PRESETS.find((p) => p.id === m.id)?.kinds ?? inferKinds(m.id, 'ark') }))
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) throw e
    }
    // no list endpoint for this key: check the key on the task list, then offer the presets
    await requestJson(`${base}/contents/generations/tasks?page_num=1&page_size=1`, { headers: authHeaders(c), timeout: 20_000 })
    return PRESETS
  },
  chat: (c, model, req) => openaiChat(trimBase(c.baseUrl), authHeaders(c), model, req),
  image: async (c, model, req, run) => ({ files: await images(c, model, req, run.signal) }),
  async video(c, model, req, run) {
    const base = trimBase(c.baseUrl)
    const ratio = req.images.length && req.mode !== 'ref' ? 'adaptive' : nearestRatio(req.width, req.height, VIDEO_RATIOS)
    const res = req.resolution && /^(480p|720p|1080p)$/i.test(req.resolution) ? req.resolution.toLowerCase() : '1080p'
    const dur = pickDuration(req.seconds, (c.options.durations as number[] | undefined) ?? (/seedance-1-5/.test(model) ? [4, 5, 6, 8, 10, 12] : [5, 10]))
    const flags = `--rs ${/lite/.test(model) && res === '1080p' ? '720p' : res} --rt ${ratio} --dur ${dur} --wm false${req.seed !== undefined && req.seed >= 0 ? ` --seed ${req.seed}` : ''}${req.camera === 'fixed' ? ' --cf true' : ''}`
    const content: any[] = [{ type: 'text', text: `${req.prompt} ${flags}` }]
    if (req.mode === 'ref') {
      for (const im of req.images.slice(0, 4)) content.push({ type: 'image_url', image_url: { url: await im.dataUrl() }, role: 'reference_image' })
    } else if (req.images[0]) {
      content.push({ type: 'image_url', image_url: { url: await req.images[0].dataUrl() }, role: 'first_frame' })
      if (req.mode === 'flf' && req.images[1]) content.push({ type: 'image_url', image_url: { url: await req.images[1].dataUrl() }, role: 'last_frame' })
    }
    const body: Record<string, unknown> = { model, content }
    if (/seedance-1-5/.test(model)) body.generate_audio = req.sound !== false
    const job = await requestJson(`${base}/contents/generations/tasks`, { ...jsonInit('POST', body, authHeaders(c), run.signal), timeout: 120_000 })
    if (!job.id) throw new ApiError(`没有返回任务：${JSON.stringify(job).slice(0, 300)}`)
    run.remote(job.id)
    const done = await poll(async () => {
      const s = await requestJson(`${base}/contents/generations/tasks/${job.id}`, { headers: authHeaders(c), signal: run.signal, timeout: 60_000 })
      if (s.status === 'succeeded') return s
      if (s.status === 'failed' || s.status === 'cancelled' || s.status === 'expired') throw new ApiError(s.error?.message ?? `视频生成失败：${s.status}`)
      return null
    }, run, { everyMs: 5000 })
    const url = done.content?.video_url
    if (!url) throw new ApiError('没有返回视频地址')
    return { files: [{ url, ext: '.mp4' }] }
  },
}
