import type { ChannelSecret, FetchedModel, ProtocolId } from './types'

/** A ready-to-call connection to one channel. */
export interface Conn {
  baseUrl: string
  headers: Record<string, string>
  secret: ChannelSecret
  /** options of the model being called */
  options: Record<string, unknown>
}

export interface MediaIn {
  /** a view URL, data URL or http URL */
  url: string
  /** filled lazily by the runner */
  load(): Promise<{ data: Buffer; mime: string }>
  /** the bytes as a data: URL */
  dataUrl(): Promise<string>
  /** a URL a remote service can fetch, when the media already lives on the web; otherwise null */
  remoteUrl(): string | null
}

export interface ImageRequest {
  prompt: string
  negative?: string
  images: MediaIn[]
  mask?: MediaIn
  width: number
  height: number
  count: number
  seed?: number
  quality?: string
  /** transparent asks for a cut-out background where the model can do it */
  background?: 'auto' | 'transparent' | 'opaque'
  ratio?: string
  resolution?: string
}

export type VideoMode = 't2v' | 'i2v' | 'flf' | 'ref' | 'extend' | 'edit' | 'lipsync' | 'keyframes' | 'motion'

export interface VideoRequest {
  prompt: string
  negative?: string
  mode: VideoMode
  images: MediaIn[]
  videos: MediaIn[]
  audios: MediaIn[]
  width: number
  height: number
  seconds: number
  seed?: number
  ratio?: string
  resolution?: string
  /** generate a soundtrack with the picture where the model can */
  sound?: boolean
  camera?: string
}

export interface SpeechRequest {
  text: string
  voice?: string
  voiceRef?: MediaIn
  speed?: number
  emotion?: string
  instructions?: string
  lang?: string
  pitch?: number
  volume?: number
}

export interface MusicRequest { prompt: string; lyrics?: string; seconds?: number; instrumental?: boolean; reference?: MediaIn }
export interface SfxRequest { prompt: string; seconds?: number }
export interface TranscribeRequest { audio: MediaIn; lang?: string }
export interface DepthRequest { image: MediaIn }

export interface GenFile { data?: Buffer; url?: string; ext: string; mime?: string }
export interface GenOutput { files: GenFile[]; text?: string; meta?: Record<string, unknown> }

export interface RunCtl {
  signal: AbortSignal
  progress(value: number, note?: string): void
  /** remembers the provider's task id so a restart can find it */
  remote(id: string): void
}

export type ContentPart = { type: 'text'; text: string } | { type: 'image'; data: string; mime: string }
export interface ToolCall { id: string; name: string; arguments: Record<string, unknown> }
export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string | ContentPart[]
  tool_calls?: ToolCall[]
  tool_call_id?: string
  name?: string
}
export interface ToolSpec { name: string; description: string; parameters: Record<string, unknown> }
export interface ChatRequest {
  system?: string
  messages: ChatMessage[]
  tools?: ToolSpec[]
  temperature?: number
  maxTokens?: number
  json?: boolean
  webSearch?: boolean
  signal?: AbortSignal
  onDelta?: (text: string) => void
  onReasoning?: (text: string) => void
}
export interface ChatResult { text: string; reasoning?: string; toolCalls: ToolCall[]; usage?: { input?: number; output?: number; total?: number } }

export interface Protocol {
  id: ProtocolId
  label: string
  defaultBaseUrl: string
  /** which secrets the form asks for */
  keyFields: ('apiKey' | 'accessKey' | 'secretKey')[]
  /** a short hint for the base URL field */
  baseHint?: string
  /** models offered when the provider has no list endpoint, or added on top of the list */
  presets?: FetchedModel[]
  /** lists the models the key can use; throws with a readable message when the key or address is wrong */
  listModels(c: Conn): Promise<FetchedModel[]>
  chat?(c: Conn, model: string, req: ChatRequest): Promise<ChatResult>
  image?(c: Conn, model: string, req: ImageRequest, run: RunCtl): Promise<GenOutput>
  video?(c: Conn, model: string, req: VideoRequest, run: RunCtl): Promise<GenOutput>
  speech?(c: Conn, model: string, req: SpeechRequest, run: RunCtl): Promise<GenOutput>
  music?(c: Conn, model: string, req: MusicRequest, run: RunCtl): Promise<GenOutput>
  sfx?(c: Conn, model: string, req: SfxRequest, run: RunCtl): Promise<GenOutput>
  transcribe?(c: Conn, model: string, req: TranscribeRequest, run: RunCtl): Promise<GenOutput>
  /** a depth picture of an image (near and far as grey levels) */
  depth?(c: Conn, model: string, req: DepthRequest, run: RunCtl): Promise<GenOutput>
}

export class ApiError extends Error {
  constructor(message: string, public status = 0, public body = '') { super(message) }
}

const TIMEOUT_MS = 120_000

/** fetch with a timeout and readable errors: the provider's own message when it sends one. */
export async function request(url: string, init: RequestInit & { timeout?: number } = {}): Promise<Response> {
  const ctl = new AbortController()
  const outer = init.signal
  const onAbort = () => ctl.abort(outer?.reason)
  outer?.addEventListener('abort', onAbort)
  const timer = setTimeout(() => ctl.abort(new Error('timeout')), init.timeout ?? TIMEOUT_MS)
  try {
    const res = await fetch(url, { ...init, signal: ctl.signal })
    if (!res.ok) {
      const body = await res.text().catch(() => '')
      throw new ApiError(`${res.status} ${providerMessage(body) || res.statusText}`, res.status, body)
    }
    return res
  } catch (e) {
    if (e instanceof ApiError) throw e
    if (outer?.aborted) throw new ApiError('已取消')
    if (ctl.signal.aborted) throw new ApiError(`请求超时：${hostOf(url)}`)
    const cause = (e as { cause?: { code?: string; message?: string } }).cause
    throw new ApiError(`无法连接 ${hostOf(url)}：${cause?.code ?? cause?.message ?? (e as Error).message}`)
  } finally {
    clearTimeout(timer)
    outer?.removeEventListener('abort', onAbort)
  }
}

export async function requestJson<T = any>(url: string, init: RequestInit & { timeout?: number } = {}): Promise<T> {
  const res = await request(url, init)
  const text = await res.text()
  if (!text) return {} as T
  try { return JSON.parse(text) as T } catch { throw new ApiError(`返回的不是 JSON：${text.slice(0, 200)}`) }
}

export const jsonInit = (method: string, body: unknown, headers: Record<string, string> = {}, signal?: AbortSignal): RequestInit => ({
  method, headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal,
})

function hostOf(url: string) {
  try { return new URL(url).host } catch { return url }
}

/** Pulls the human message out of the usual error bodies (OpenAI, Anthropic, Gemini, Ark, DashScope, Kling, MiniMax). */
export function providerMessage(body: string): string {
  if (!body) return ''
  try {
    const j = JSON.parse(body)
    const m = j?.error?.message ?? j?.error?.msg ?? (typeof j?.error === 'string' ? j.error : undefined) ?? j?.message ?? j?.msg
      ?? j?.base_resp?.status_msg ?? j?.detail?.message ?? (typeof j?.detail === 'string' ? j.detail : undefined) ?? j?.errors?.[0]?.message
    const code = j?.error?.code ?? j?.code ?? j?.base_resp?.status_code
    return m ? `${m}${code && code !== 0 && String(code) !== String(m) ? ` (${code})` : ''}` : body.slice(0, 300)
  } catch {
    return body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300)
  }
}

export const trimBase = (url: string) => url.trim().replace(/\/+$/, '')

/** Waits, polling `check` until it returns a value; gives up after `maxMs`. */
export async function poll<T>(check: () => Promise<T | null>, run: RunCtl, { everyMs = 4000, maxMs = 30 * 60_000 } = {}): Promise<T> {
  const start = Date.now()
  // one listener for the whole wait: adding one per tick left hundreds behind on a long video
  let wake: (() => void) | null = null
  const onAbort = () => { wake?.() }
  run.signal.addEventListener('abort', onAbort)
  try {
    for (;;) {
      if (run.signal.aborted) throw new ApiError('已取消')
      const out = await check()
      if (out !== null) return out
      if (Date.now() - start > maxMs) throw new ApiError('等待生成结果超时')
      await new Promise<void>((resolve) => {
        wake = resolve
        setTimeout(resolve, everyMs)
      })
      wake = null
    }
  } finally {
    run.signal.removeEventListener('abort', onAbort)
  }
}

export const extFromMime = (mime: string, fallback = '.bin') => {
  const m = mime.split(';')[0].trim().toLowerCase()
  return ({
    'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif', 'video/mp4': '.mp4', 'video/webm': '.webm', 'video/quicktime': '.mov',
    'audio/mpeg': '.mp3', 'audio/mp3': '.mp3', 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/wave': '.wav', 'audio/flac': '.flac', 'audio/ogg': '.ogg', 'audio/aac': '.aac', 'audio/mp4': '.m4a', 'audio/opus': '.opus',
  } as Record<string, string>)[m] ?? fallback
}

export const extFromUrl = (url: string, fallback: string) => {
  try {
    const m = /\.(png|jpe?g|webp|gif|mp4|webm|mov|mp3|wav|flac|ogg|m4a|aac)$/i.exec(new URL(url).pathname)
    return m ? `.${m[1].toLowerCase().replace('jpeg', 'jpg')}` : fallback
  } catch { return fallback }
}

export const b64 = (data: Buffer) => data.toString('base64')

/** Nearest "W:H" among the ratios a provider accepts. */
export function nearestRatio(w: number, h: number, ratios: string[]): string {
  const r = w / h
  let best = ratios[0]
  let diff = Infinity
  for (const s of ratios) {
    const [a, b] = s.split(':').map(Number)
    const d = Math.abs(Math.log(a / b) - Math.log(r))
    if (d < diff) { diff = d; best = s }
  }
  return best
}

export function pickDuration(seconds: number, allowed: number[]): number {
  return allowed.reduce((best, d) => (Math.abs(d - seconds) < Math.abs(best - seconds) ? d : best), allowed[0])
}
