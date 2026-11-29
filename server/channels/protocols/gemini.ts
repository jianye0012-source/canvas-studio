import {
  ApiError, extFromMime, jsonInit, nearestRatio, poll, request, requestJson, trimBase,
  type ChatMessage, type ChatRequest, type ChatResult, type Conn, type GenFile, type Protocol, type ToolCall,
} from '../protocol'
import type { FetchedModel, ModelKind } from '../types'
import { inferKinds } from '../infer'
import { sseJson } from './openai'

const headersOf = (c: Conn): Record<string, string> => ({ ...(c.secret.apiKey ? { 'x-goog-api-key': c.secret.apiKey } : {}), ...c.headers })

const SCHEMA_KEYS = new Set(['type', 'format', 'description', 'nullable', 'enum', 'properties', 'required', 'items', 'minItems', 'maxItems', 'minimum', 'maximum', 'anyOf', 'title'])

/** Gemini takes an OpenAPI subset of JSON Schema: drop what it rejects. */
export function geminiSchema(s: any): any {
  if (Array.isArray(s)) return s.map(geminiSchema)
  if (!s || typeof s !== 'object') return s
  const out: any = {}
  for (const [k, v] of Object.entries(s)) {
    if (!SCHEMA_KEYS.has(k)) continue
    if (k === 'type' && Array.isArray(v)) {
      const types = v.filter((t) => t !== 'null')
      out.type = types[0] ?? 'string'
      if (v.includes('null')) out.nullable = true
      continue
    }
    if (k === 'properties') out.properties = Object.fromEntries(Object.entries(v as object).map(([pk, pv]) => [pk, geminiSchema(pv)]))
    else if (k === 'items' || k === 'anyOf') out[k] = geminiSchema(v)
    else out[k] = v
  }
  if (out.type === 'object' && !out.properties) out.properties = {}
  if (!out.type && !out.anyOf) out.type = 'string'
  return out
}

function toContents(messages: ChatMessage[]) {
  const names = new Map<string, string>()
  const out: any[] = []
  const push = (role: 'user' | 'model', parts: any[]) => {
    const last = out[out.length - 1]
    if (last && last.role === role) last.parts.push(...parts)
    else out.push({ role, parts })
  }
  for (const m of messages) {
    if (m.role === 'system') continue
    if (m.role === 'tool') {
      const text = typeof m.content === 'string' ? m.content : m.content.map((p) => (p.type === 'text' ? p.text : '')).join('\n')
      let response: unknown
      try { response = JSON.parse(text) } catch { response = { result: text } }
      if (!response || typeof response !== 'object' || Array.isArray(response)) response = { result: response }
      push('user', [{ functionResponse: { name: names.get(m.tool_call_id ?? '') ?? m.name ?? 'tool', response } }])
      continue
    }
    const parts: any[] = typeof m.content === 'string'
      ? (m.content ? [{ text: m.content }] : [])
      : m.content.map((p) => (p.type === 'text' ? { text: p.text } : { inline_data: { mime_type: p.mime, data: p.data } }))
    for (const t of m.tool_calls ?? []) {
      names.set(t.id, t.name)
      parts.push({ functionCall: { name: t.name, args: t.arguments }, ...((t as any).signature ? { thoughtSignature: (t as any).signature } : {}) })
    }
    if (parts.length) push(m.role === 'assistant' ? 'model' : 'user', parts)
  }
  return out
}

function readParts(parts: any[], acc: { text: string; reasoning: string; calls: ToolCall[]; files: GenFile[] }, req?: ChatRequest) {
  for (const p of parts ?? []) {
    if (p.text && p.thought) { acc.reasoning += p.text; req?.onReasoning?.(p.text) }
    else if (p.text) { acc.text += p.text; req?.onDelta?.(p.text) }
    if (p.functionCall) acc.calls.push({ id: `${p.functionCall.name}_${acc.calls.length}_${Date.now().toString(36)}`, name: p.functionCall.name, arguments: p.functionCall.args ?? {}, ...(p.thoughtSignature ? { signature: p.thoughtSignature } : {}) } as ToolCall)
    const inline = p.inlineData ?? p.inline_data
    if (inline?.data) acc.files.push({ data: Buffer.from(inline.data, 'base64'), ext: extFromMime(inline.mimeType ?? inline.mime_type ?? 'image/png', '.png'), mime: inline.mimeType ?? inline.mime_type })
  }
}

async function generate(c: Conn, model: string, body: any, req?: ChatRequest) {
  const base = trimBase(c.baseUrl)
  const acc = { text: '', reasoning: '', calls: [] as ToolCall[], files: [] as GenFile[], usage: undefined as ChatResult['usage'] }
  const name = model.startsWith('models/') ? model : `models/${model}`
  if (req?.onDelta || req?.onReasoning) {
    const res = await request(`${base}/${name}:streamGenerateContent?alt=sse`, { ...jsonInit('POST', body, headersOf(c), req.signal), timeout: 600_000 })
    for await (const chunk of sseJson(res)) {
      readParts(chunk.candidates?.[0]?.content?.parts, acc, req)
      if (chunk.usageMetadata) acc.usage = { input: chunk.usageMetadata.promptTokenCount, output: chunk.usageMetadata.candidatesTokenCount, total: chunk.usageMetadata.totalTokenCount }
    }
  } else {
    const data = await requestJson(`${base}/${name}:generateContent`, { ...jsonInit('POST', body, headersOf(c), req?.signal), timeout: 600_000 })
    const cand = data.candidates?.[0]
    if (!cand && data.promptFeedback?.blockReason) throw new ApiError(`内容被拦截：${data.promptFeedback.blockReason}`)
    readParts(cand?.content?.parts, acc)
    if (data.usageMetadata) acc.usage = { input: data.usageMetadata.promptTokenCount, output: data.usageMetadata.candidatesTokenCount, total: data.usageMetadata.totalTokenCount }
    if (!acc.text && !acc.calls.length && !acc.files.length && cand?.finishReason && cand.finishReason !== 'STOP') throw new ApiError(`生成被中止：${cand.finishReason}`)
  }
  return acc
}

async function chat(c: Conn, model: string, req: ChatRequest): Promise<ChatResult> {
  const system = [req.system, ...req.messages.filter((m) => m.role === 'system').map((m) => (typeof m.content === 'string' ? m.content : ''))].filter(Boolean).join('\n\n')
  const body: any = {
    contents: toContents(req.messages),
    ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
    generationConfig: { ...(req.temperature !== undefined ? { temperature: req.temperature } : {}), ...(req.maxTokens ? { maxOutputTokens: req.maxTokens } : {}), ...(req.json ? { responseMimeType: 'application/json' } : {}) },
  }
  const tools: any[] = []
  if (req.tools?.length) tools.push({ functionDeclarations: req.tools.map((t) => ({ name: t.name, description: t.description, parameters: geminiSchema(t.parameters) })) })
  if (req.webSearch && !req.tools?.length) tools.push({ google_search: {} })
  if (tools.length) body.tools = tools
  const acc = await generate(c, model, body, req)
  return { text: acc.text.trim(), reasoning: acc.reasoning || undefined, toolCalls: acc.calls, usage: acc.usage }
}

const IMAGE_RATIOS = ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9']

function pcmToWav(pcm: Buffer, rate = 24000, channels = 1, bits = 16): Buffer {
  const h = Buffer.alloc(44)
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12)
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(channels, 22); h.writeUInt32LE(rate, 24)
  h.writeUInt32LE(rate * channels * bits / 8, 28); h.writeUInt16LE(channels * bits / 8, 32); h.writeUInt16LE(bits, 34)
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([h, pcm])
}

function kindsOf(m: any): ModelKind[] {
  const id = String(m.name ?? '').replace(/^models\//, '')
  const methods: string[] = m.supportedGenerationMethods ?? []
  if (methods.includes('predictLongRunning') || /veo/.test(id)) return ['video']
  if (methods.includes('predict') && /imagen/.test(id)) return ['image']
  if (methods.includes('embedContent') || methods.includes('embedText')) return ['embedding']
  if (/tts/.test(id)) return ['speech']
  if (/image/.test(id)) return ['image', 'image-edit', 'vision']
  if (/lyria/.test(id)) return ['music']
  return inferKinds(id, 'gemini')
}

export const gemini: Protocol = {
  id: 'gemini',
  label: 'Google Gemini',
  defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
  baseHint: '默认 https://generativelanguage.googleapis.com/v1beta，也可填兼容 Gemini 原生接口的中转地址',
  keyFields: ['apiKey'],
  async listModels(c) {
    const base = trimBase(c.baseUrl)
    const out: FetchedModel[] = []
    let token = ''
    for (let page = 0; page < 10; page++) {
      const data = await requestJson(`${base}/models?pageSize=1000${token ? `&pageToken=${encodeURIComponent(token)}` : ''}`, { headers: headersOf(c), timeout: 20_000 })
      for (const m of data.models ?? []) out.push({ id: String(m.name).replace(/^models\//, ''), label: m.displayName, kinds: kindsOf(m) })
      token = data.nextPageToken
      if (!token) break
    }
    return out
  },
  chat,
  async image(c, model, req, run) {
    const base = trimBase(c.baseUrl)
    const aspectRatio = nearestRatio(req.width, req.height, IMAGE_RATIOS)
    if (/imagen/.test(model)) {
      const data = await requestJson(`${base}/models/${model}:predict`, {
        ...jsonInit('POST', { instances: [{ prompt: req.prompt }], parameters: { sampleCount: Math.min(4, Math.max(1, req.count)), aspectRatio, ...(req.negative ? { negativePrompt: req.negative } : {}) } }, headersOf(c), run.signal),
        timeout: 600_000,
      })
      const files = (data.predictions ?? []).filter((p: any) => p.bytesBase64Encoded).map((p: any) => ({ data: Buffer.from(p.bytesBase64Encoded, 'base64'), ext: extFromMime(p.mimeType ?? 'image/png', '.png') }))
      if (!files.length) throw new ApiError('没有返回图片')
      return { files }
    }
    const parts: any[] = [{ text: req.prompt }]
    for (const im of req.images) {
      const { data, mime } = await im.load()
      parts.push({ inline_data: { mime_type: mime, data: data.toString('base64') } })
    }
    const imageSize = req.resolution && ['1K', '2K', '4K'].includes(req.resolution) ? req.resolution : undefined
    const files: GenFile[] = []
    let text = ''
    for (let i = 0; i < Math.max(1, req.count); i++) {
      const acc = await generate(c, model, {
        contents: [{ role: 'user', parts }],
        generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio, ...(imageSize && /pro|3/.test(model) ? { imageSize } : {}) } },
      }, { messages: [], signal: run.signal })
      files.push(...acc.files)
      text ||= acc.text
    }
    if (!files.length) throw new ApiError(`模型没有返回图片${text ? `：${text.slice(0, 200)}` : ''}`)
    return { files }
  },
  async video(c, model, req, run) {
    const base = trimBase(c.baseUrl)
    const instance: any = { prompt: req.prompt }
    if (req.images[0]) {
      const { data, mime } = await req.images[0].load()
      instance.image = { bytesBase64Encoded: data.toString('base64'), mimeType: mime }
    }
    if (req.images[1] && req.mode === 'flf') {
      const { data, mime } = await req.images[1].load()
      instance.lastFrame = { bytesBase64Encoded: data.toString('base64'), mimeType: mime }
    }
    const parameters: any = { aspectRatio: nearestRatio(req.width, req.height, ['16:9', '9:16']) }
    if (req.negative) parameters.negativePrompt = req.negative
    const allowed = (c.options.durations as number[] | undefined) ?? [4, 6, 8]
    parameters.durationSeconds = allowed.reduce((b, d) => (Math.abs(d - req.seconds) < Math.abs(b - req.seconds) ? d : b), allowed[0])
    if (req.resolution) parameters.resolution = req.resolution
    const op = await requestJson(`${base}/models/${model}:predictLongRunning`, { ...jsonInit('POST', { instances: [instance], parameters }, headersOf(c), run.signal), timeout: 300_000 })
    if (!op.name) throw new ApiError(`没有返回任务：${JSON.stringify(op).slice(0, 300)}`)
    run.remote(op.name)
    const done = await poll(async () => {
      const s = await requestJson(`${base}/${op.name}`, { headers: headersOf(c), signal: run.signal, timeout: 60_000 })
      if (s.error) throw new ApiError(s.error.message ?? '视频生成失败')
      return s.done ? s : null
    }, run, { everyMs: 8000 })
    const samples = done.response?.generateVideoResponse?.generatedSamples ?? done.response?.videos ?? []
    const uri = samples[0]?.video?.uri ?? samples[0]?.uri
    if (!uri) throw new ApiError(`没有返回视频：${JSON.stringify(done.response ?? {}).slice(0, 300)}${done.response?.generateVideoResponse?.raiMediaFilteredReasons ? '（内容被过滤）' : ''}`)
    const res = await request(uri, { headers: headersOf(c), signal: run.signal, timeout: 600_000 })
    return { files: [{ data: Buffer.from(await res.arrayBuffer()), ext: '.mp4' }] }
  },
  async speech(c, model, req, run) {
    const text = [req.instructions, req.emotion && `用${req.emotion}的语气说`].filter(Boolean).join('，')
    const acc = await generate(c, model, {
      contents: [{ role: 'user', parts: [{ text: text ? `${text}：${req.text}` : req.text }] }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: req.voice || 'Kore' } } } },
    }, { messages: [], signal: run.signal })
    const audio = acc.files[0]
    if (!audio?.data) throw new ApiError('没有返回音频')
    const pcm = /L16|pcm/i.test(audio.mime ?? '')
    const rate = Number(/rate=(\d+)/.exec(audio.mime ?? '')?.[1] ?? 24000)
    return { files: [pcm ? { data: pcmToWav(audio.data, rate), ext: '.wav' } : audio] }
  },
}
