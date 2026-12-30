import { randomUUID } from 'node:crypto'

import {
  ApiError, jsonInit, nearestRatio, poll, request, requestJson, trimBase,
  type Conn, type GenOutput, type MediaIn, type Protocol, type RunCtl, type VideoRequest, type VideoMode,
} from '../protocol'
import { authHeaders, openai } from './openai'

/**
 * 透明人 (Toumingren) is an OpenAI-compatible relay with one addition: video generation is a JSON
 * task API on /v1/videos (create) and /v1/videos/{id} (poll), where the completed task carries a
 * public URL. Pictures, chat and the model list stay on the OpenAI shapes.
 */

const RATIOS = ['16:9', '9:16', '4:3', '3:4', '1:1', '21:9']

/** Modes this gateway can express; the rest are edits of an existing video, which it does not take. */
const SUPPORTED: VideoMode[] = ['t2v', 'i2v', 'flf', 'ref', 'keyframes']

const secondsOf = (seconds: number) => Math.max(4, Math.min(45, Math.round(seconds || 5)))

async function inline(media: MediaIn): Promise<string> {
  // a local file has to travel as a data URL; one already on the web stays a URL
  return media.remoteUrl() ?? await media.dataUrl()
}

async function webUrl(media: MediaIn, what: string): Promise<string> {
  const url = media.remoteUrl()
  if (!url) throw new ApiError(`透明人渠道的${what}需要公网可访问的 URL，本地文件不能直接作为${what}`)
  return url
}

async function video(c: Conn, model: string, req: VideoRequest, run: RunCtl): Promise<GenOutput> {
  if (!SUPPORTED.includes(req.mode)) throw new ApiError(`透明人渠道暂不支持「${req.mode}」模式的视频，请改用文生视频、首帧、首尾帧或参考图`)
  const base = trimBase(c.baseUrl)
  const headers = { ...authHeaders(c), 'Idempotency-Key': randomUUID() }

  const [first, last] = req.mode === 'flf' || req.mode === 'keyframes' ? req.images.slice(0, 2) : req.mode === 'i2v' ? req.images.slice(0, 1) : []
  // reference mode takes every picture as a reference; the other modes already used theirs as frames
  const refs = req.mode === 'ref' ? req.images : []
  const body: Record<string, unknown> = {
    model,
    ...(req.prompt.trim() ? { prompt: req.prompt } : {}),
    seconds: secondsOf(req.seconds),
    size: `${Math.round(req.width)}x${Math.round(req.height)}`,
    ratio: nearestRatio(req.width, req.height, RATIOS),
    ...(req.sound ? { generate_audio: true } : {}),
    ...(first ? { first_frame: await inline(first) } : {}),
    ...(last ? { last_frame: await inline(last) } : {}),
    ...(refs.length ? { reference_images: await Promise.all(refs.map(inline)) } : {}),
    ...(req.videos.length ? { reference_videos: await Promise.all(req.videos.map((v) => webUrl(v, '参考视频').then((url) => ({ url })))) } : {}),
    ...(req.audios.length ? { reference_audios: await Promise.all(req.audios.map((a) => webUrl(a, '参考音频'))) } : {}),
  }

  const job = await requestJson(`${base}/videos`, jsonInit('POST', body, headers, run.signal))
  const id = String(job.id ?? job.task_id ?? '')
  if (!id) throw new ApiError(`透明人没有返回任务 id：${JSON.stringify(job).slice(0, 300)}`)
  run.remote(id)

  const done = await poll(async () => {
    const s = await requestJson(`${base}/videos/${id}`, { headers: authHeaders(c), signal: run.signal, timeout: 60_000 })
    if (typeof s.progress === 'number') run.progress(Math.min(0.99, Math.max(0, s.progress / 100)))
    if (s.status === 'completed' || s.status === 'succeeded') return s
    if (s.status === 'failed' || s.status === 'cancelled') throw new ApiError(s.error?.message ?? s.error?.code ?? `视频生成失败：${s.status}`)
    return null
  }, run, { everyMs: Number(c.options.pollMs) || 5000 })

  const url = done.url ?? done.video_url ?? done.output?.url
  if (url) return { files: [{ url: String(url), ext: '.mp4' }] }
  const res = await request(`${base}/videos/${id}/content`, { headers: authHeaders(c), signal: run.signal, timeout: 600_000 })
  return { files: [{ data: Buffer.from(await res.arrayBuffer()), ext: '.mp4' }] }
}

export const toumingren: Protocol = {
  id: 'toumingren',
  label: '透明人',
  defaultBaseUrl: 'https://api.toumingren.xyz/v1',
  baseHint: '填到 /v1 为止：https://api.toumingren.xyz/v1（Claude Code 才用不带 /v1 的地址）',
  keyFields: ['apiKey'],
  listModels: (c) => openai.listModels(c),
  chat: (c, model, req) => openai.chat!(c, model, req),
  image: (c, model, req, run) => openai.image!(c, model, req, run),
  speech: (c, model, req, run) => openai.speech!(c, model, req, run),
  transcribe: (c, model, req, run) => openai.transcribe!(c, model, req, run),
  video,
}
