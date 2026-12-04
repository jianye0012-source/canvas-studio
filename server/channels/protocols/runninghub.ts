import { ApiError, poll, requestJson, trimBase, type Conn, type ImageRequest, type MediaIn, type Protocol, type RunCtl, type SpeechRequest, type VideoRequest } from '../protocol'
import CATALOG from './runninghub-models.json'
import type { FetchedModel, ModelKind } from '../types'

/**
 * RunningHub 模型 API: every model is its own endpoint under /openapi/v2, so the model id *is* the path
 * ("seedream-v5.5/image-to-image", "kling-video-o1/image-to-video"). Calls are asynchronous — post the
 * parameters, get a taskId, then poll /openapi/v2/query.
 *
 * Its endpoints do not agree on field names: a picture goes in as `imageUrl`, `imageUrls` or `firstImageUrl`,
 * and the shape as `aspectRatio`, `ratio`, `size` or plain width/height — the spelling differs between models
 * of the same vendor. runninghub-models.json, generated from their API docs, says which spelling each endpoint
 * wants; a model that is not in it (a new one, or one added by hand) falls back to the commonest names.
 *
 * Endpoints only take media as URLs, so local files go through /media/upload/binary first; those links last
 * about a day, which outlives any one generation.
 */
interface Spec {
  /** display name */
  n: string
  k: 'image' | 'video' | 'speech' | 'music' | '3d' | 'other'
  /** the field a picture goes in */
  img?: 'imageUrl' | 'imageUrls' | 'firstImageUrl'
  last?: 'lastImageUrl'
  vid?: 'videoUrl' | 'videoUrls'
  aud?: 'audioUrl' | 'audioUrls'
  /** how the shape is asked for */
  ar?: 'aspectRatio' | 'ratio' | 'size' | 'wh'
  dur?: number
  res?: string[]
  neg?: number
  seed?: number
  snd?: 'generateAudio' | 'sound'
  /** required fields the canvas has no notion of, with the default its docs give (kling's `mode`, hitem3d's `requestType`…) */
  fix?: Record<string, unknown>
  /** required media fields spelled some other way (`firstFrameUrl`, `frontImageUrl`…) */
  altimg?: string[]
  /** the prompt field under another name (`text_prompt`) */
  alttext?: string
  /** required values only the user has, such as the id of a voice they trained; supplied through 额外参数 */
  needs?: string[]
}

const SPECS = CATALOG as unknown as Record<string, Spec>

const KINDS: Record<Spec['k'], ModelKind[]> = {
  image: ['image'], video: ['video'], speech: ['speech'], music: ['music'], '3d': ['image'], other: ['image'],
}

/** What an endpoint does and which fields it wants; guessed from the path when it is not in the catalog. */
export function specOf(path: string): Spec {
  const known = SPECS[path.replace(/^\/+/, '')]
  if (known) return known
  const p = path.toLowerCase()
  const video = /to-video|video-edit|video-extend|-video\b|video\//.test(p)
  const k: Spec['k'] = video ? 'video' : /to-audio|speech|tts|voice/.test(p) ? 'speech' : /music|song/.test(p) ? 'music' : 'image'
  return { n: path, k, img: 'imageUrls', ...(video ? { ar: 'aspectRatio' as const, dur: 1 } : { ar: 'wh' as const }) }
}

export function kindsOfPath(path: string): ModelKind[] {
  const spec = specOf(path)
  const kinds = [...KINDS[spec.k]]
  // an endpoint that takes a picture and returns one is also an editor
  if (spec.k === 'image' && spec.img) kinds.push('image-edit')
  return kinds
}

const MODELS: FetchedModel[] = Object.entries(SPECS).map(([id, s]) => ({ id, label: `${s.n}（${id}）`, kinds: kindsOfPath(id) }))

const headersOf = (c: Conn) => {
  const key = c.secret.apiKey
  if (!key) throw new ApiError('RunningHub 需要填写 API Key（模型 API 只支持企业级-共享 Key）')
  return { Authorization: `Bearer ${key}`, ...c.headers }
}

/** Picture sizes RunningHub accepts: each side 240–11520, the area 0.92–8.29 MP, the ratio within 1/16–16. */
const SIDE = [240, 11520] as const
const AREA = [921_600, 8_294_400] as const

export function fitSize(w: number, h: number): [number, number] {
  const ratio = Math.min(16, Math.max(1 / 16, (w || 1024) / (h || 1024)))
  let height = Math.sqrt((w * h || AREA[0]) / ratio)
  let width = height * ratio
  const area = width * height
  const scale = area < AREA[0] ? Math.sqrt(AREA[0] / area) : area > AREA[1] ? Math.sqrt(AREA[1] / area) : 1
  width = Math.min(SIDE[1], Math.max(SIDE[0], Math.round(width * scale)))
  height = Math.min(SIDE[1], Math.max(SIDE[0], Math.round(height * scale)))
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

const RATIOS = ['21:9', '16:9', '4:3', '3:2', '1:1', '2:3', '3:4', '9:16'] as const

/** The listed ratio closest to the canvas node's shape. */
export function nearestRatioOf(w: number, h: number): string {
  const want = (w || 1) / (h || 1)
  return RATIOS.reduce((best, r) => {
    const [a, b] = r.split(':').map(Number)
    return Math.abs(a / b - want) < Math.abs(Number(best.split(':')[0]) / Number(best.split(':')[1]) - want) ? r : best
  }, '1:1' as string)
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

/** Puts the media into whichever field this endpoint named, one URL or a list as it asks. */
async function putMedia(c: Conn, body: Record<string, unknown>, field: string | undefined, items: MediaIn[]) {
  if (!field || !items.length) return
  const urls = await Promise.all(items.map((m) => mediaUrl(c, m)))
  body[field] = field.endsWith('Urls') ? urls : urls[0]
}

interface TaskReply { taskId?: string; status?: string; errorCode?: string; errorMessage?: string; results?: { url?: string; outputType?: string; text?: string }[] | null }

const DONE = new Set(['SUCCESS', 'FAILED', 'CANCELED', 'CANCELLED', 'TIMEOUT', 'ERROR'])

async function runTask(c: Conn, model: string, body: Record<string, unknown>, run: RunCtl, note: string) {
  const spec = specOf(model)
  if (spec.alttext && body.prompt !== undefined) body[spec.alttext] = body.prompt
  const base = trimBase(c.baseUrl)
  const path = String(model).replace(/^\/+/, '')
  const extra = (c.options.params ?? c.options.extra) as Record<string, unknown> | undefined
  const full = { ...body, ...(extra && typeof extra === 'object' ? extra : {}) }
  // values only the user has (a voice id they trained) can only come from 额外参数; say so before spending a call
  const missing = (spec.needs ?? []).filter((k) => full[k] === undefined)
  if (missing.length) throw new ApiError(`这个模型还需要 ${missing.join('、')}，请在模型的「额外参数」里填上`)
  const started = await requestJson<TaskReply>(`${base}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headersOf(c) },
    body: JSON.stringify(full),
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

/** Writes the shape into the field this endpoint uses for it. */
function putShape(body: Record<string, unknown>, spec: Spec, w: number, h: number) {
  if (spec.ar === 'wh') {
    const [width, height] = fitSize(w, h)
    body.width = width
    body.height = height
  } else if (spec.ar === 'aspectRatio' || spec.ar === 'ratio') {
    body[spec.ar] = nearestRatioOf(w, h)
  } else if (spec.ar === 'size') {
    const [width, height] = fitSize(w, h)
    body.size = `${width}x${height}`
  }
}

export const runninghub: Protocol = {
  id: 'runninghub',
  label: 'RunningHub 模型 API',
  defaultBaseUrl: 'https://www.runninghub.cn/openapi/v2',
  baseHint: '模型 API 填到 /openapi/v2 为止。它的 LLM 接口是另一套，用「OpenAI 兼容」协议加 https://llm.runninghub.cn/v1',
  keyFields: ['apiKey'],
  presets: MODELS,

  /** It has no model-list endpoint; the list ships with the app, taken from its API docs. */
  async listModels() {
    return MODELS
  },

  async image(c, model, req: ImageRequest, run) {
    const spec = specOf(model)
    const body: Record<string, unknown> = { ...spec.fix, prompt: req.prompt }
    // sending `resolution` makes these endpoints ignore width/height, which would throw the canvas ratio away
    putShape(body, spec, req.width, req.height)
    if (spec.neg && req.negative) body.negativePrompt = req.negative
    if (spec.seed && req.seed !== undefined && req.seed >= 0) body.seed = req.seed
    if (req.background === 'transparent') { body.background = 'transparent'; body.outputFormat = 'png' }
    await putMedia(c, body, spec.img ?? spec.altimg?.[0], req.images)
    return runTask(c, model, body, run, '出图中')
  },

  async video(c, model, req: VideoRequest, run) {
    const spec = specOf(model)
    const body: Record<string, unknown> = { ...spec.fix, prompt: req.prompt }
    if (spec.dur) body.duration = String(Math.round(req.seconds))
    putShape(body, spec, req.width, req.height)
    if (spec.res?.length && req.resolution) {
      const want = req.resolution.toLowerCase()
      const hit = spec.res.find((r) => r.toLowerCase() === want)
      if (hit) body.resolution = hit
    }
    if (spec.neg && req.negative) body.negativePrompt = req.negative
    if (spec.seed && req.seed !== undefined && req.seed >= 0) body.seed = req.seed
    if (spec.snd && req.sound !== undefined) body[spec.snd] = req.sound
    // first/last frame endpoints take one picture each, the rest take the list
    if (spec.last && req.images.length > 1) {
      await putMedia(c, body, spec.img, [req.images[0]])
      await putMedia(c, body, spec.last, [req.images[req.images.length - 1]])
    } else {
      await putMedia(c, body, spec.img ?? spec.altimg?.[0], req.images)
    }
    await putMedia(c, body, spec.vid, req.videos)
    await putMedia(c, body, spec.aud, req.audios)
    return runTask(c, model, body, run, '出片中')
  },

  async speech(c, model, req: SpeechRequest, run) {
    const spec = specOf(model)
    const body: Record<string, unknown> = { ...spec.fix, text: req.text, prompt: req.text }
    if (req.voice) body.voiceId = req.voice
    if (req.speed !== undefined) body.speed = req.speed
    return runTask(c, model, body, run, '合成中')
  },
}
