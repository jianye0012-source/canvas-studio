import { ApiError, poll, request, requestJson, trimBase, type Conn, type ImageRequest, type MediaIn, type Protocol, type RunCtl, type SpeechRequest, type VideoRequest } from '../protocol'
import type { FetchedModel, ModelKind } from '../types'

/**
 * RunningHub 模型 API: every model is its own endpoint under /openapi/v2, so the model id *is* the path
 * ("seedream-v4.7/text-to-image", "rhart-video/sparkvideo-2.0-fast/multimodal-video"). Calls are asynchronous —
 * post the parameters, get a taskId back, then poll /openapi/v2/query until the task finishes.
 *
 * Its endpoints only take pictures as URLs, so local media goes through /openapi/v2/media/upload/binary first;
 * those links last about a day, which outlives any single generation.
 *
 * The parameters differ per model (width/height here, resolution/duration there). We send the ones the canvas
 * knows and the model's own "额外参数" on top, so a model with unusual fields works without a code change.
 */
const PRESETS: FetchedModel[] = [
  { id: 'seedream-v5-pro/text-to-image', label: 'Seedream v5 Pro 文生图', kinds: ['image'] },
  { id: 'seedream-v5-pro/image-to-image', label: 'Seedream v5 Pro 图生图', kinds: ['image', 'image-edit'] },
  { id: 'seedream-v5-flash/text-to-image', label: 'Seedream v5 Flash 文生图', kinds: ['image'] },
  { id: 'seedream-v5-flash/image-to-image', label: 'Seedream v5 Flash 图生图', kinds: ['image', 'image-edit'] },
  { id: 'seedream-v4.7/text-to-image', label: 'Seedream v4.7 文生图', kinds: ['image'] },
  { id: 'seedream-v4.7/image-to-image', label: 'Seedream v4.7 图生图', kinds: ['image', 'image-edit'] },
  { id: 'z-image/turbo', label: 'Z-Image Turbo 文生图', kinds: ['image'] },
  { id: 'rhart-video/sparkvideo-2.0-fast/multimodal-video', label: 'Seedance 2.0 Fast 多模态视频', kinds: ['video'] },
]

const headersOf = (c: Conn) => {
  const key = c.secret.apiKey
  if (!key) throw new ApiError('RunningHub 需要填写 API Key（模型 API 只支持企业级-共享 Key）')
  return { Authorization: `Bearer ${key}`, ...c.headers }
}

/** What a model endpoint does, from its path: "…/text-to-image" makes pictures, "…-video" makes video. */
export function kindsOfPath(path: string): ModelKind[] {
  const p = path.toLowerCase()
  if (/(text|image|video|audio)-to-3d|tripo|hitem3d|miora-3d|hunyuan.*3d/.test(p)) return ['image']
  if (/to-video|video-edit|multimodal-video|-video\b|video\//.test(p)) return ['video']
  if (/to-audio|speech|tts|voice-clone|音/.test(p)) return ['speech']
  if (/music|song|mureka/.test(p)) return ['music']
  if (/image-to-image|edit|upscale|超清|repaint/.test(p)) return ['image', 'image-edit']
  if (/to-image|image/.test(p)) return ['image']
  return ['image']
}


/** Picture sizes RunningHub accepts: each side 240–11520, the area 0.92–8.29 MP, the ratio within 1/16–16. */
const SIDE = [240, 11520] as const
const AREA = [921_600, 8_294_400] as const

export function fitSize(w: number, h: number): [number, number] {
  let ratio = Math.min(16, Math.max(1 / 16, (w || 1024) / (h || 1024)))
  let height = Math.sqrt((w * h || AREA[0]) / ratio)
  let width = height * ratio
  const area = width * height
  const scale = area < AREA[0] ? Math.sqrt(AREA[0] / area) : area > AREA[1] ? Math.sqrt(AREA[1] / area) : 1
  width = Math.round(width * scale)
  height = Math.round(height * scale)
  // a very long side can still fall outside the per-side range; pulling it back changes the ratio slightly
  width = Math.min(SIDE[1], Math.max(SIDE[0], width))
  height = Math.min(SIDE[1], Math.max(SIDE[0], height))
  if (width * height > AREA[1]) {
    const back = Math.sqrt(AREA[1] / (width * height))
    width = Math.max(SIDE[0], Math.floor(width * back))
    height = Math.max(SIDE[0], Math.floor(height * back))
  }
  if (width * height < AREA[0]) {
    const up = Math.sqrt(AREA[0] / (width * height))
    width = Math.min(SIDE[1], Math.ceil(width * up))
    height = Math.min(SIDE[1], Math.ceil(height * up))
  }
  return [width, height]
}

/** A URL RunningHub can fetch: an http one is passed through, local media is uploaded first. */
async function mediaUrl(c: Conn, m: MediaIn): Promise<string> {
  const remote = m.remoteUrl()
  if (remote) return remote
  const { data, mime } = await m.load()
  const form = new FormData()
  form.append('file', new Blob([new Uint8Array(data)], { type: mime }), `input.${(mime.split('/')[1] || 'png').replace('jpeg', 'jpg')}`)
  const out = await requestJson<{ code: number; message?: string; data?: { download_url?: string } }>(
    `${trimBase(c.baseUrl)}/media/upload/binary`,
    { method: 'POST', headers: headersOf(c), body: form, timeout: 300_000 },
  )
  if (out.code !== 0 || !out.data?.download_url) throw new ApiError(`上传素材失败：${out.message ?? out.code}`)
  return out.data.download_url
}

interface TaskReply { taskId?: string; status?: string; errorCode?: string; errorMessage?: string; results?: { url?: string; outputType?: string; text?: string }[] | null }

const DONE = new Set(['SUCCESS', 'FAILED', 'CANCELED', 'CANCELLED', 'TIMEOUT', 'ERROR'])

/** Posts the parameters to the model's own endpoint, waits for the task, and returns its files. */
async function runTask(c: Conn, model: string, body: Record<string, unknown>, run: RunCtl, note: string) {
  const base = trimBase(c.baseUrl)
  const path = String(model).replace(/^\/+/, '')
  const extra = (c.options.params ?? c.options.extra) as Record<string, unknown> | undefined
  const started = await requestJson<TaskReply>(`${base}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headersOf(c) },
    body: JSON.stringify({ ...body, ...(extra && typeof extra === 'object' ? extra : {}) }),
    signal: run.signal,
    timeout: 120_000,
  })
  if (!started.taskId) throw new ApiError(started.errorMessage || '没有返回 taskId，请检查模型路径是否正确')
  run.remote(started.taskId)
  run.progress(0.1, note)

  const finished = started.status && DONE.has(started.status) ? started : await poll(async () => {
    const out = await requestJson<TaskReply>(`${base}/query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headersOf(c) },
      body: JSON.stringify({ taskId: started.taskId }),
      signal: run.signal,
      timeout: 60_000,
    })
    return out.status && DONE.has(out.status) ? out : null
  }, run, { everyMs: 4000 })

  if (finished.status !== 'SUCCESS') {
    throw new ApiError(finished.errorMessage || finished.errorCode || `任务${finished.status === 'FAILED' ? '失败' : `结束于 ${finished.status}`}`)
  }
  const files = (finished.results ?? []).filter((r) => r.url).map((r) => ({ url: r.url!, ext: `.${(r.outputType || r.url!.split('.').pop() || 'png').replace(/^\./, '')}` }))
  const text = (finished.results ?? []).map((r) => r.text).filter(Boolean).join('\n')
  if (!files.length && !text) throw new ApiError('任务完成但没有返回结果')
  return { files, ...(text ? { text } : {}) }
}

export const runninghub: Protocol = {
  id: 'runninghub',
  label: 'RunningHub 模型 API',
  defaultBaseUrl: 'https://www.runninghub.cn/openapi/v2',
  baseHint: '模型 API 填到 /openapi/v2 为止。它的 LLM 接口是另一套，用「OpenAI 兼容」协议加 https://llm.runninghub.cn/v1',
  keyFields: ['apiKey'],
  presets: PRESETS,

  /** It has no model-list endpoint: the model id is the endpoint path, copied from its API docs. */
  async listModels() {
    return PRESETS
  },

  async image(c, model, req: ImageRequest, run) {
    // its picture endpoints ignore width/height as soon as `resolution` is sent, so the canvas ratio is kept by
    // sending the size only; a model that wants `resolution` instead takes it from 额外参数
    const [width, height] = fitSize(req.width, req.height)
    const body: Record<string, unknown> = { prompt: req.prompt, width, height }
    if (req.background === 'transparent') { body.background = 'transparent'; body.outputFormat = 'png' }
    if (req.images.length) body.imageUrls = await Promise.all(req.images.map((m) => mediaUrl(c, m)))
    return runTask(c, model, body, run, '出图中')
  },

  async video(c, model, req: VideoRequest, run) {
    const body: Record<string, unknown> = { prompt: req.prompt, duration: String(Math.round(req.seconds)) }
    if (req.resolution) body.resolution = req.resolution.toLowerCase() // video endpoints spell these 480p/720p/2k
    if (req.ratio) body.ratio = req.ratio
    if (req.seed !== undefined && req.seed >= 0) body.seed = req.seed
    if (req.sound !== undefined) body.generateAudio = req.sound
    if (req.images.length) body.imageUrls = await Promise.all(req.images.map((m) => mediaUrl(c, m)))
    if (req.videos.length) body.videoUrls = await Promise.all(req.videos.map((m) => mediaUrl(c, m)))
    if (req.audios.length) body.audioUrls = await Promise.all(req.audios.map((m) => mediaUrl(c, m)))
    return runTask(c, model, body, run, '出片中')
  },

  async speech(c, model, req: SpeechRequest, run) {
    const body: Record<string, unknown> = { text: req.text, prompt: req.text }
    if (req.voice) body.voiceId = req.voice
    if (req.speed !== undefined) body.speed = req.speed
    return runTask(c, model, body, run, '合成中')
  },
}

/** Kept out of the protocol object so the upload helper can be exercised on its own. */
export const __test = { mediaUrl, kindsOfPath, request }
