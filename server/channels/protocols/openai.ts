import {
  ApiError, b64, extFromMime, jsonInit, nearestRatio, poll, request, requestJson, trimBase,
  type ChatMessage, type ChatRequest, type ChatResult, type Conn, type GenFile, type GenOutput, type ImageRequest, type Protocol, type ToolCall,
} from '../protocol'
import { inferKinds } from '../infer'

export const authHeaders = (c: Conn): Record<string, string> => ({
  ...(c.secret.apiKey ? { Authorization: `Bearer ${c.secret.apiKey}` } : {}),
  ...c.headers,
})

/** OpenAI-style messages from our neutral ones. */
export function openaiMessages(system: string | undefined, messages: ChatMessage[]) {
  const out: any[] = system ? [{ role: 'system', content: system }] : []
  for (const m of messages) {
    if (m.role === 'tool') {
      out.push({ role: 'tool', tool_call_id: m.tool_call_id, content: typeof m.content === 'string' ? m.content : m.content.map((p) => (p.type === 'text' ? p.text : '')).join('\n') })
      continue
    }
    const content = typeof m.content === 'string' ? m.content : m.content.map((p) => (p.type === 'text' ? { type: 'text', text: p.text } : { type: 'image_url', image_url: { url: `data:${p.mime};base64,${p.data}` } }))
    const msg: any = { role: m.role, content }
    if (m.tool_calls?.length) {
      msg.tool_calls = m.tool_calls.map((t) => ({ id: t.id, type: 'function', function: { name: t.name, arguments: JSON.stringify(t.arguments) } }))
      if (!m.content || (typeof m.content === 'string' && !m.content.trim())) msg.content = null
    }
    out.push(msg)
  }
  return out
}

const THINK = /<think>([\s\S]*?)<\/think>/g

function parseArgs(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object') return raw as Record<string, unknown>
  try {
    const v = JSON.parse(String(raw || '{}'))
    return v && typeof v === 'object' ? v : {}
  } catch { return {} }
}

/** Chat completions with optional tools; streams deltas when asked. Works for any OpenAI-compatible endpoint. */
export async function openaiChat(base: string, headers: Record<string, string>, model: string, req: ChatRequest, extra: Record<string, unknown> = {}): Promise<ChatResult> {
  const body: Record<string, unknown> = {
    model,
    messages: openaiMessages(req.system, req.messages),
    ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
    ...(req.maxTokens ? { max_tokens: req.maxTokens } : {}),
    ...(req.tools?.length ? { tools: req.tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } })), tool_choice: 'auto' } : {}),
    ...(req.json ? { response_format: { type: 'json_object' } } : {}),
    ...extra,
  }
  const stream = !!(req.onDelta || req.onReasoning)
  if (!stream) {
    const data = await requestJson(`${base}/chat/completions`, { ...jsonInit('POST', body, headers, req.signal), timeout: 600_000 })
    const msg = data?.choices?.[0]?.message ?? {}
    let text = typeof msg.content === 'string' ? msg.content : Array.isArray(msg.content) ? msg.content.map((p: any) => p.text ?? '').join('') : ''
    let reasoning = String(msg.reasoning_content ?? msg.reasoning ?? '')
    text = text.replace(THINK, (_: string, t: string) => { reasoning += t; return '' }).trim()
    const toolCalls: ToolCall[] = (msg.tool_calls ?? []).map((t: any, i: number) => ({ id: t.id || `call_${i}`, name: t.function?.name ?? '', arguments: parseArgs(t.function?.arguments) }))
    return { text, reasoning: reasoning || undefined, toolCalls, usage: usageOf(data?.usage) }
  }
  const res = await request(`${base}/chat/completions`, { ...jsonInit('POST', { ...body, stream: true }, headers, req.signal), timeout: 600_000 })
  let text = ''
  let reasoning = ''
  const calls: { id: string; name: string; args: string }[] = []
  let usage: ChatResult['usage']
  let inThink = false
  for await (const data of sseJson(res)) {
    if (data.usage) usage = usageOf(data.usage)
    const delta = data.choices?.[0]?.delta
    if (!delta) continue
    const r = delta.reasoning_content ?? delta.reasoning
    if (r) { reasoning += r; req.onReasoning?.(r) }
    if (typeof delta.content === 'string' && delta.content) {
      let piece = delta.content as string
      // models that think inline in <think> tags
      if (piece.includes('<think>')) { inThink = true; piece = piece.replace('<think>', '') }
      if (inThink) {
        const end = piece.indexOf('</think>')
        if (end < 0) { reasoning += piece; req.onReasoning?.(piece); continue }
        reasoning += piece.slice(0, end)
        req.onReasoning?.(piece.slice(0, end))
        piece = piece.slice(end + 8)
        inThink = false
      }
      if (piece) { text += piece; req.onDelta?.(piece) }
    }
    for (const t of delta.tool_calls ?? []) {
      const i = t.index ?? calls.length
      calls[i] ??= { id: '', name: '', args: '' }
      if (t.id) calls[i].id = t.id
      if (t.function?.name) calls[i].name += t.function.name
      if (t.function?.arguments) calls[i].args += t.function.arguments
    }
  }
  const toolCalls = calls.filter(Boolean).map((c, i) => ({ id: c.id || `call_${i}`, name: c.name, arguments: parseArgs(c.args) }))
  return { text: text.trim(), reasoning: reasoning || undefined, toolCalls, usage }
}

const usageOf = (u: any): ChatResult['usage'] => (u ? { input: u.prompt_tokens ?? u.input_tokens, output: u.completion_tokens ?? u.output_tokens, total: u.total_tokens } : undefined)

/** Parses a text/event-stream body into its JSON data lines. */
export async function* sseJson(res: Response): AsyncGenerator<any> {
  const reader = res.body!.getReader()
  const dec = new TextDecoder()
  let buf = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    let i: number
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim()
      buf = buf.slice(i + 1)
      if (!line.startsWith('data:')) continue
      const payload = line.slice(5).trim()
      if (!payload || payload === '[DONE]') continue
      try { yield JSON.parse(payload) } catch { /* partial line */ }
    }
  }
}

export async function listOpenAiModels(base: string, headers: Record<string, string>) {
  const data = await requestJson(`${base}/models`, { headers, timeout: 20_000 })
  const list: any[] = Array.isArray(data?.data) ? data.data : Array.isArray(data?.models) ? data.models : Array.isArray(data) ? data : []
  return list.map((m) => String(m.id ?? m.name ?? m.model ?? '')).filter(Boolean).sort().map((id) => ({ id, kinds: inferKinds(id, 'openai') }))
}

const GPT_IMAGE_SIZES = ['1024x1024', '1536x1024', '1024x1536']
const DALLE3_SIZES = ['1024x1024', '1792x1024', '1024x1792']

function sizeFor(model: string, w: number, h: number, c: Conn): string {
  const fixed = c.options.sizes as string[] | undefined
  const list = fixed?.length ? fixed : /gpt-image-1|gpt-image-1\.5/.test(model) ? GPT_IMAGE_SIZES : /dall-e-3/.test(model) ? DALLE3_SIZES : /dall-e-2/.test(model) ? ['1024x1024', '512x512', '256x256'] : null
  if (!list) return `${Math.round(w / 16) * 16}x${Math.round(h / 16) * 16}`
  const ratio = nearestRatio(w, h, list.map((s) => s.replace('x', ':')))
  return ratio.replace(':', 'x')
}

async function imageFiles(data: any): Promise<GenFile[]> {
  const out: GenFile[] = []
  for (const d of data?.data ?? []) {
    if (d.b64_json) out.push({ data: Buffer.from(d.b64_json, 'base64'), ext: '.png' })
    else if (d.url) out.push({ url: d.url, ext: '.png' })
  }
  if (!out.length) throw new ApiError(`没有返回图片：${JSON.stringify(data).slice(0, 300)}`)
  return out
}

/** Images inside a chat reply: OpenRouter-style message.images, inline data URLs, or markdown image links. */
export function imagesInChat(msg: any): GenFile[] {
  const files: GenFile[] = []
  for (const im of msg?.images ?? []) {
    const url = im?.image_url?.url ?? im?.url
    if (url) files.push(fileFromUrl(url))
  }
  const content = typeof msg?.content === 'string' ? msg.content : Array.isArray(msg?.content) ? msg.content.map((p: any) => p?.text ?? p?.image_url?.url ?? '').join('\n') : ''
  for (const m of content.matchAll(/(data:image\/[a-z+]+;base64,[A-Za-z0-9+/=]+)/g)) files.push(fileFromUrl(m[1]))
  if (!files.length) for (const m of content.matchAll(/!\[[^\]]*\]\((https?:[^)\s]+)\)/g)) files.push({ url: m[1], ext: '.png' })
  return files
}

function fileFromUrl(url: string): GenFile {
  const m = /^data:([^;]+);base64,(.*)$/s.exec(url)
  return m ? { data: Buffer.from(m[2], 'base64'), ext: extFromMime(m[1], '.png') } : { url, ext: '.png' }
}

/** Some relays serve image models through chat completions (Gemini image, Nano Banana, ...). */
const viaChat = (model: string, c: Conn) => c.options.imageVia === 'chat' || (c.options.imageVia !== 'images' && /gemini|nano-?banana|image-preview|gpt-4o-image|grok-.*image/.test(model.toLowerCase()))

export async function openaiImage(c: Conn, model: string, req: ImageRequest, signal: AbortSignal): Promise<GenOutput> {
  if (viaChat(model, c)) {
    const base = trimBase(c.baseUrl)
    const parts: any[] = [{ type: 'text', text: `${req.prompt}\n\n(输出一张图片，画面比例约 ${req.width}:${req.height})` }]
    for (const im of req.images) parts.push({ type: 'image_url', image_url: { url: await im.dataUrl() } })
    const files: GenFile[] = []
    for (let i = 0; i < Math.max(1, req.count); i++) {
      const data = await requestJson(`${base}/chat/completions`, { ...jsonInit('POST', { model, messages: [{ role: 'user', content: parts }], modalities: ['image', 'text'] }, authHeaders(c), signal), timeout: 600_000 })
      files.push(...imagesInChat(data?.choices?.[0]?.message))
    }
    if (files.length) return { files }
    if (c.options.imageVia === 'chat') throw new ApiError('模型没有返回图片，请确认该模型支持图片输出')
    // the relay may serve this model through the Images API instead, and its refusal says exactly why
    return imagesApi(c, model, req, signal)
  }
  return imagesApi(c, model, req, signal)
}

async function imagesApi(c: Conn, model: string, req: ImageRequest, signal: AbortSignal): Promise<GenOutput> {
  const base = trimBase(c.baseUrl)
  const headers = authHeaders(c)
  const size = sizeFor(model, req.width, req.height, c)
  const gptImage = /gpt-image/.test(model)
  const common: Record<string, string> = { model, prompt: req.prompt, n: String(Math.max(1, req.count)), size }
  if (gptImage && req.quality) common.quality = ({ low: 'low', standard: 'medium', high: 'high', ultra: 'high', max: 'high' } as Record<string, string>)[req.quality] ?? 'auto'
  if (gptImage && req.background === 'transparent') common.background = 'transparent'
  if (!req.images.length) {
    const body: Record<string, unknown> = { ...common, n: Number(common.n) }
    if (!gptImage && /dall-e/.test(model)) body.response_format = 'b64_json'
    if (req.seed !== undefined && !gptImage && !/dall-e/.test(model)) body.seed = req.seed
    if (req.negative) body.negative_prompt = req.negative
    const data = await requestJson(`${base}/images/generations`, { ...jsonInit('POST', body, headers, signal), timeout: 600_000 })
    return { files: await imageFiles(data) }
  }
  const form = new FormData()
  for (const [k, v] of Object.entries(common)) form.append(k, v)
  const multi = gptImage || c.options.multiImage === true
  for (const [i, im] of (multi ? req.images : req.images.slice(0, 1)).entries()) {
    const { data, mime } = await im.load()
    form.append(multi ? 'image[]' : 'image', new Blob([new Uint8Array(data)], { type: mime }), `image${i}${extFromMime(mime, '.png')}`)
  }
  if (req.mask) {
    const { data, mime } = await req.mask.load()
    form.append('mask', new Blob([new Uint8Array(data)], { type: mime }), 'mask.png')
  }
  const data = await requestJson(`${base}/images/edits`, { method: 'POST', headers, body: form, signal, timeout: 600_000 })
  return { files: await imageFiles(data) }
}

const SORA_SIZES = ['1280x720', '720x1280', '1792x1024', '1024x1792']

export const openai: Protocol = {
  id: 'openai',
  label: 'OpenAI 兼容',
  defaultBaseUrl: 'https://api.openai.com/v1',
  baseHint: '填到 /v1 为止，例如 https://api.openai.com/v1、https://api.deepseek.com/v1，或中转站地址',
  keyFields: ['apiKey'],
  listModels: (c) => listOpenAiModels(trimBase(c.baseUrl), authHeaders(c)),
  chat: (c, model, req) => openaiChat(trimBase(c.baseUrl), authHeaders(c), model, req),
  image: (c, model, req, run) => openaiImage(c, model, req, run.signal),
  async video(c, model, req, run) {
    const base = trimBase(c.baseUrl)
    const headers = authHeaders(c)
    const form = new FormData()
    form.append('model', model)
    form.append('prompt', req.prompt)
    const allowed = (c.options.durations as number[] | undefined) ?? [4, 8, 12]
    form.append('seconds', String(allowed.reduce((b, d) => (Math.abs(d - req.seconds) < Math.abs(b - req.seconds) ? d : b), allowed[0])))
    const sizes = ((c.options.sizes as string[] | undefined) ?? SORA_SIZES).map((s) => s.replace('x', ':'))
    form.append('size', nearestRatio(req.width, req.height, sizes).replace(':', 'x'))
    if (req.images[0]) {
      const { data, mime } = await req.images[0].load()
      form.append('input_reference', new Blob([new Uint8Array(data)], { type: mime }), `ref${extFromMime(mime, '.png')}`)
    }
    const job = await requestJson(`${base}/videos`, { method: 'POST', headers, body: form, signal: run.signal, timeout: 300_000 })
    const id = String(job.id ?? job.task_id ?? '')
    if (!id) throw new ApiError(`没有返回任务 id：${JSON.stringify(job).slice(0, 300)}`)
    run.remote(id)
    const done = await poll(async () => {
      const s = await requestJson(`${base}/videos/${id}`, { headers, signal: run.signal, timeout: 60_000 })
      if (typeof s.progress === 'number') run.progress(s.progress / 100)
      if (s.status === 'completed' || s.status === 'succeeded') return s
      if (s.status === 'failed' || s.status === 'cancelled') throw new ApiError(s.error?.message ?? `视频生成失败：${s.status}`)
      return null
    }, run, { everyMs: 5000 })
    const url = done.video_url ?? done.url ?? done.output?.url
    if (url) return { files: [{ url, ext: '.mp4' }] }
    const res = await request(`${base}/videos/${id}/content`, { headers, signal: run.signal, timeout: 600_000 })
    return { files: [{ data: Buffer.from(await res.arrayBuffer()), ext: '.mp4' }] }
  },
  async speech(c, model, req, run) {
    const base = trimBase(c.baseUrl)
    const body: Record<string, unknown> = { model, input: req.text, voice: req.voice || 'alloy', response_format: 'mp3' }
    if (req.speed) body.speed = req.speed
    if (req.instructions || req.emotion) body.instructions = [req.instructions, req.emotion && `情绪：${req.emotion}`].filter(Boolean).join('；')
    const res = await request(`${base}/audio/speech`, { ...jsonInit('POST', body, authHeaders(c), run.signal), timeout: 300_000 })
    return { files: [{ data: Buffer.from(await res.arrayBuffer()), ext: '.mp3' }] }
  },
  async transcribe(c, model, req, run) {
    const base = trimBase(c.baseUrl)
    const { data, mime } = await req.audio.load()
    const form = new FormData()
    form.append('model', model)
    form.append('file', new Blob([new Uint8Array(data)], { type: mime }), `audio${extFromMime(mime, '.mp3')}`)
    form.append('response_format', 'verbose_json')
    if (req.lang) form.append('language', req.lang)
    const out = await requestJson(`${base}/audio/transcriptions`, { method: 'POST', headers: authHeaders(c), body: form, signal: run.signal, timeout: 600_000 })
    return { files: [], text: String(out.text ?? ''), meta: { segments: out.segments ?? [] } }
  },
}

export { b64 }
