import { ApiError, jsonInit, pickDuration, poll, requestJson, trimBase, type Conn, type GenFile, type Protocol, type RunCtl } from '../protocol'
import type { FetchedModel } from '../types'
import { inferKinds } from '../infer'
import { authHeaders, listOpenAiModels, openaiChat } from './openai'

/** Alibaba Cloud Model Studio (阿里云百炼 / DashScope): Qwen chat, Qwen-Image, Wan images and videos, Qwen TTS. */
const PRESETS: FetchedModel[] = [
  { id: 'qwen-image-plus', label: '通义千问 Qwen-Image Plus', kinds: ['image'] },
  { id: 'qwen-image', label: 'Qwen-Image', kinds: ['image'] },
  { id: 'qwen-image-edit-plus', label: 'Qwen-Image-Edit Plus（多图编辑）', kinds: ['image-edit'] },
  { id: 'qwen-image-edit', label: 'Qwen-Image-Edit', kinds: ['image-edit'] },
  { id: 'wan2.5-t2i-preview', label: '万相 2.5 文生图', kinds: ['image'] },
  { id: 'wan2.2-t2i-flash', label: '万相 2.2 文生图 Flash', kinds: ['image'] },
  { id: 'wan2.5-i2i-preview', label: '万相 2.5 图像编辑', kinds: ['image-edit'] },
  { id: 'wan2.5-t2v-preview', label: '万相 2.5 文生视频（有声）', kinds: ['video'] },
  { id: 'wan2.5-i2v-preview', label: '万相 2.5 图生视频（有声）', kinds: ['video'] },
  { id: 'wan2.2-t2v-plus', label: '万相 2.2 文生视频', kinds: ['video'] },
  { id: 'wan2.2-i2v-plus', label: '万相 2.2 图生视频', kinds: ['video'] },
  { id: 'wan2.2-kf2v-flash', label: '万相 2.2 首尾帧', kinds: ['video'] },
  { id: 'qwen3-tts-flash', label: 'Qwen3 TTS Flash', kinds: ['speech'] },
  { id: 'qwen-tts', label: 'Qwen TTS', kinds: ['speech'] },
]

const root = (c: Conn) => trimBase(c.baseUrl).replace(/\/(compatible-mode|api)\/v1$/, '')
const compat = (c: Conn) => `${root(c)}/compatible-mode/v1`

async function task(c: Conn, path: string, body: unknown, run: RunCtl): Promise<any> {
  const job = await requestJson(`${root(c)}${path}`, { ...jsonInit('POST', body, { ...authHeaders(c), 'X-DashScope-Async': 'enable' }, run.signal), timeout: 120_000 })
  const id = job.output?.task_id
  if (!id) throw new ApiError(`没有返回任务：${JSON.stringify(job).slice(0, 300)}`)
  run.remote(id)
  return poll(async () => {
    const s = await requestJson(`${root(c)}/api/v1/tasks/${id}`, { headers: authHeaders(c), signal: run.signal, timeout: 60_000 })
    const st = s.output?.task_status
    if (st === 'SUCCEEDED') return s.output
    if (st === 'FAILED' || st === 'CANCELED' || st === 'UNKNOWN') throw new ApiError(s.output?.message ?? `任务失败：${st}`)
    return null
  }, run, { everyMs: 4000 })
}

const star = (w: number, h: number) => `${w}*${h}`

function qwenImageSize(w: number, h: number) {
  const sizes = ['1664*928', '1472*1104', '1328*1328', '1104*1472', '928*1664']
  const r = w / h
  return sizes.reduce((best, s) => {
    const [a, b] = s.split('*').map(Number)
    const [x, y] = best.split('*').map(Number)
    return Math.abs(Math.log(a / b / r)) < Math.abs(Math.log(x / y / r)) ? s : best
  })
}

function fitArea(w: number, h: number, area: number, max = 1440) {
  const s = Math.sqrt(area / (w * h))
  return [Math.min(max, Math.round(w * s / 16) * 16), Math.min(max, Math.round(h * s / 16) * 16)] as const
}

export const dashscope: Protocol = {
  id: 'dashscope',
  label: '阿里云百炼（通义 / 万相）',
  defaultBaseUrl: 'https://dashscope.aliyuncs.com',
  baseHint: '默认 https://dashscope.aliyuncs.com，国际站用 https://dashscope-intl.aliyuncs.com',
  keyFields: ['apiKey'],
  presets: PRESETS,
  async listModels(c) {
    const listed = await listOpenAiModels(compat(c), authHeaders(c))
    const ids = new Set(listed.map((m) => m.id))
    return [...listed.map((m) => ({ ...m, kinds: PRESETS.find((p) => p.id === m.id)?.kinds ?? inferKinds(m.id, 'dashscope') })), ...PRESETS.filter((p) => !ids.has(p.id))]
  },
  chat: (c, model, req) => openaiChat(compat(c), authHeaders(c), model, req, req.webSearch ? { enable_search: true } : {}),
  async image(c, model, req, run) {
    const files: GenFile[] = []
    if (/^qwen-image/.test(model)) {
      const content: any[] = []
      for (const im of req.images.slice(0, 3)) content.push({ image: await im.dataUrl() })
      content.push({ text: req.prompt })
      const parameters: Record<string, unknown> = { watermark: false, prompt_extend: false, ...(req.negative ? { negative_prompt: req.negative } : {}) }
      const edit = /edit/.test(model)
      if (!edit) parameters.size = qwenImageSize(req.width, req.height)
      if (edit && /plus/.test(model)) parameters.n = Math.min(6, Math.max(1, req.count))
      if (req.seed !== undefined && req.seed >= 0) parameters.seed = req.seed
      const rounds = edit && /plus/.test(model) ? 1 : Math.max(1, req.count)
      for (let i = 0; i < rounds; i++) {
        const data = await requestJson(`${root(c)}/api/v1/services/aigc/multimodal-generation/generation`, {
          ...jsonInit('POST', { model, input: { messages: [{ role: 'user', content }] }, parameters }, authHeaders(c), run.signal), timeout: 600_000,
        })
        for (const part of data.output?.choices?.[0]?.message?.content ?? []) if (part.image) files.push({ url: part.image, ext: '.png' })
      }
    } else if (/i2i|imageedit/.test(model)) {
      if (!req.images.length) throw new ApiError('该模型需要输入图片')
      const out = await task(c, '/api/v1/services/aigc/image2image/image-synthesis', {
        model, input: { prompt: req.prompt, images: await Promise.all(req.images.slice(0, 3).map((im) => im.dataUrl())) }, parameters: { n: Math.min(4, Math.max(1, req.count)) },
      }, run)
      for (const r of out.results ?? []) if (r.url) files.push({ url: r.url, ext: '.png' })
    } else {
      const [w, h] = fitArea(req.width, req.height, 1024 * 1024)
      const out = await task(c, '/api/v1/services/aigc/text2image/image-synthesis', {
        model, input: { prompt: req.prompt, ...(req.negative ? { negative_prompt: req.negative } : {}) }, parameters: { size: star(w, h), n: Math.min(4, Math.max(1, req.count)), ...(req.seed !== undefined && req.seed >= 0 ? { seed: req.seed } : {}) },
      }, run)
      for (const r of out.results ?? []) if (r.url) files.push({ url: r.url, ext: '.png' })
    }
    if (!files.length) throw new ApiError('没有返回图片')
    return { files }
  },
  async video(c, model, req, run) {
    const input: Record<string, unknown> = { prompt: req.prompt, ...(req.negative ? { negative_prompt: req.negative } : {}) }
    const parameters: Record<string, unknown> = { prompt_extend: false, watermark: false }
    const res = (req.resolution ?? '1080p').toUpperCase()
    if (/kf2v/.test(model)) {
      if (!req.images[0]) throw new ApiError('首尾帧模型需要首帧图片')
      input.first_frame_url = await req.images[0].dataUrl()
      if (req.images[1]) input.last_frame_url = await req.images[1].dataUrl()
      parameters.resolution = res.replace('P', '') === '480' ? '480P' : res
    } else if (/i2v/.test(model) || req.images.length) {
      if (!req.images[0]) throw new ApiError('图生视频需要一张图片')
      input.img_url = await req.images[0].dataUrl()
      parameters.resolution = res
    } else {
      const area = res === '480P' ? 832 * 480 : res === '720P' ? 1280 * 720 : 1920 * 1080
      const [w, h] = fitArea(req.width, req.height, area, 1920)
      parameters.size = star(w, h)
    }
    if (/wan2\.5/.test(model)) {
      parameters.duration = pickDuration(req.seconds, [5, 10])
      if (req.audios[0]) input.audio_url = await req.audios[0].dataUrl()
      parameters.audio = req.sound !== false
    } else parameters.duration = 5
    if (req.seed !== undefined && req.seed >= 0) parameters.seed = req.seed
    const out = await task(c, '/api/v1/services/aigc/video-generation/video-synthesis', { model, input, parameters }, run)
    if (!out.video_url) throw new ApiError('没有返回视频地址')
    return { files: [{ url: out.video_url, ext: '.mp4' }] }
  },
  async speech(c, model, req, run) {
    const data = await requestJson(`${root(c)}/api/v1/services/aigc/multimodal-generation/generation`, {
      ...jsonInit('POST', { model, input: { text: req.text, voice: req.voice || 'Cherry', ...(req.lang ? { language_type: req.lang === 'zh' ? 'Chinese' : req.lang === 'en' ? 'English' : 'Auto' } : {}) } }, authHeaders(c), run.signal), timeout: 300_000,
    })
    const url = data.output?.audio?.url
    if (!url) throw new ApiError('没有返回音频')
    return { files: [{ url, ext: '.wav' }] }
  },
}
