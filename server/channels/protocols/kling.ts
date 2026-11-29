import { createHmac } from 'node:crypto'

import { ApiError, jsonInit, nearestRatio, pickDuration, poll, requestJson, trimBase, type Conn, type MediaIn, type Protocol, type RunCtl } from '../protocol'
import type { FetchedModel } from '../types'

/** Kling (可灵): access key + secret key signed into a short-lived JWT. */
const PRESETS: FetchedModel[] = [
  { id: 'kling-v2-5-turbo', label: '可灵 2.5 Turbo', kinds: ['video'] },
  { id: 'kling-v2-1-master', label: '可灵 2.1 Master', kinds: ['video'] },
  { id: 'kling-v2-1', label: '可灵 2.1（图生视频 / 首尾帧）', kinds: ['video'] },
  { id: 'kling-v2-master', label: '可灵 2.0 Master', kinds: ['video'] },
  { id: 'kling-v1-6', label: '可灵 1.6（多图参考）', kinds: ['video'] },
  { id: 'kling-v2-1@image', label: '可灵图片 2.1', kinds: ['image', 'image-edit'] },
  { id: 'kling-v2@image', label: '可灵图片 2.0', kinds: ['image', 'image-edit'] },
  { id: 'kling-v1-5@image', label: '可灵图片 1.5', kinds: ['image', 'image-edit'] },
]

const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')

function token(c: Conn): string {
  const { accessKey, secretKey, apiKey } = c.secret
  if (!accessKey || !secretKey) {
    if (apiKey) return apiKey
    throw new ApiError('可灵需要填写 Access Key 和 Secret Key')
  }
  const now = Math.floor(Date.now() / 1000)
  const head = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const body = b64url(JSON.stringify({ iss: accessKey, exp: now + 1800, nbf: now - 5 }))
  const sig = b64url(createHmac('sha256', secretKey).update(`${head}.${body}`).digest())
  return `${head}.${body}.${sig}`
}

const headersOf = (c: Conn) => ({ Authorization: `Bearer ${token(c)}`, ...c.headers })

/** Kling takes images as bare base64 (no data: prefix) or as URLs. */
async function img(m: MediaIn) {
  const remote = m.remoteUrl()
  if (remote) return remote
  const { data } = await m.load()
  return data.toString('base64')
}

function check(data: any) {
  if (data?.code !== undefined && data.code !== 0) throw new ApiError(`${data.message ?? '请求失败'} (${data.code})`)
  return data
}

async function job(c: Conn, path: string, body: unknown, run: RunCtl) {
  const base = trimBase(c.baseUrl)
  const res = check(await requestJson(`${base}${path}`, { ...jsonInit('POST', body, headersOf(c), run.signal), timeout: 120_000 }))
  const id = res.data?.task_id
  if (!id) throw new ApiError('没有返回任务 id')
  run.remote(id)
  return poll(async () => {
    const s = check(await requestJson(`${base}${path}/${id}`, { headers: headersOf(c), signal: run.signal, timeout: 60_000 }))
    const st = s.data?.task_status
    if (st === 'succeed') return s.data
    if (st === 'failed') throw new ApiError(s.data?.task_status_msg ?? '生成失败')
    return null
  }, run, { everyMs: 5000 })
}

const RATIOS = ['16:9', '9:16', '1:1']
const IMAGE_RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4', '3:2', '2:3', '21:9']

export const kling: Protocol = {
  id: 'kling',
  label: '可灵 Kling',
  defaultBaseUrl: 'https://api-beijing.klingai.com',
  baseHint: '国内 https://api-beijing.klingai.com，海外 https://api-singapore.klingai.com',
  keyFields: ['accessKey', 'secretKey'],
  presets: PRESETS,
  async listModels(c) {
    check(await requestJson(`${trimBase(c.baseUrl)}/v1/videos/text2video?pageNum=1&pageSize=1`, { headers: headersOf(c), timeout: 20_000 }))
    return PRESETS
  },
  async image(c, model, req, run) {
    const name = model.replace(/@image$/, '')
    const body: Record<string, unknown> = { model_name: name, prompt: req.prompt, n: Math.min(9, Math.max(1, req.count)), aspect_ratio: nearestRatio(req.width, req.height, IMAGE_RATIOS) }
    if (req.negative) body.negative_prompt = req.negative
    if (req.images[0]) body.image = await img(req.images[0])
    const out = await job(c, '/v1/images/generations', body, run)
    const files = (out.task_result?.images ?? []).map((i: any) => ({ url: i.url, ext: '.png' }))
    if (!files.length) throw new ApiError('没有返回图片')
    return { files }
  },
  async video(c, model, req, run) {
    const body: Record<string, unknown> = {
      model_name: model, prompt: req.prompt, duration: String(pickDuration(req.seconds, [5, 10])), mode: c.options.mode ?? (/master/.test(model) ? 'pro' : 'std'),
      ...(req.negative ? { negative_prompt: req.negative } : {}),
    }
    let path = '/v1/videos/text2video'
    if (req.mode === 'ref' && req.images.length > 1) {
      path = '/v1/videos/multi-image2video'
      body.model_name = 'kling-v1-6'
      body.image_list = await Promise.all(req.images.slice(0, 4).map(async (m) => ({ image: await img(m) })))
      body.aspect_ratio = nearestRatio(req.width, req.height, RATIOS)
    } else if (req.images[0]) {
      path = '/v1/videos/image2video'
      body.image = await img(req.images[0])
      if (req.mode === 'flf' && req.images[1]) body.image_tail = await img(req.images[1])
    } else {
      body.aspect_ratio = nearestRatio(req.width, req.height, RATIOS)
    }
    const out = await job(c, path, body, run)
    const url = out.task_result?.videos?.[0]?.url
    if (!url) throw new ApiError('没有返回视频')
    return { files: [{ url, ext: '.mp4' }] }
  },
}
