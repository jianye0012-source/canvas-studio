import { ffmpeg } from '../../media'
import { ApiError, jsonInit, poll, request, requestJson, trimBase, type Conn, type MediaIn, type Protocol } from '../protocol'
import type { FetchedModel } from '../types'

/**
 * fal.ai: a queue in front of many hosted models, called by endpoint id (e.g. "fal-ai/image-preprocessors/depth-anything/v2").
 * Used here for depth maps (panorama to 3D space); other endpoints can be added by hand as models of the channel.
 */
const PRESETS: FetchedModel[] = [
  { id: 'fal-ai/image-preprocessors/depth-anything/v2', label: 'Depth Anything V2（深度图）', kinds: ['depth'] },
  { id: 'microsoft/moge-2', label: 'MoGe-2（单图几何与深度）', kinds: ['depth'] },
]

const headersOf = (c: Conn) => {
  if (!c.secret.apiKey) throw new ApiError('fal.ai 需要填写 API Key')
  return { Authorization: `Key ${c.secret.apiKey}`, ...c.headers }
}

/** fal takes inputs as URLs or data URLs; big pictures are shrunk to 2048 wide first so the request stays small. */
async function imageUrl(m: MediaIn): Promise<string> {
  const remote = m.remoteUrl()
  if (remote) return remote
  const { data, mime } = await m.load()
  if (data.length <= 3_000_000) return `data:${mime};base64,${data.toString('base64')}`
  const jpg = (await ffmpeg(['-i', 'pipe:0', '-vf', "scale='min(2048,iw)':-2:flags=area", '-frames:v', '1', '-q:v', '3', '-f', 'image2', '-c:v', 'mjpeg', 'pipe:1'], { input: data })).stdout
  return `data:image/jpeg;base64,${jpg.toString('base64')}`
}

/** Submits to the queue and waits for the result JSON. */
async function queued(c: Conn, model: string, input: Record<string, unknown>, run: Parameters<NonNullable<Protocol['depth']>>[3]) {
  const headers = headersOf(c)
  const sub = await requestJson(`${trimBase(c.baseUrl)}/${model}`, { ...jsonInit('POST', input, headers, run.signal), timeout: 120_000 })
  const id = sub.request_id
  if (!id || !sub.status_url || !sub.response_url) throw new ApiError('fal.ai 没有返回任务 id')
  run.remote(id)
  await poll(async () => {
    const s = await requestJson(sub.status_url, { headers, signal: run.signal, timeout: 60_000 })
    if (s.status === 'COMPLETED') return true
    if (s.status === 'IN_PROGRESS') run.progress(0.3)
    return null
  }, run, { everyMs: 2000, maxMs: 20 * 60_000 })
  return requestJson(sub.response_url, { headers, signal: run.signal, timeout: 120_000 })
}

/** The depth picture in a result: endpoints name it differently. */
function depthUrl(out: any): string | null {
  for (const k of ['depth_map', 'depth', 'depth_image', 'image']) {
    const v = out?.[k]
    if (typeof v === 'string' && v) return v
    if (typeof v?.url === 'string') return v.url
  }
  return typeof out?.images?.[0]?.url === 'string' ? out.images[0].url : null
}

export const fal: Protocol = {
  id: 'fal',
  label: 'fal.ai',
  defaultBaseUrl: 'https://queue.fal.run',
  baseHint: '一般不用改；模型 ID 填 fal 上的接口名，例如 fal-ai/image-preprocessors/depth-anything/v2',
  keyFields: ['apiKey'],
  presets: PRESETS,
  async listModels(c) {
    // fal has no per-key model list; a status query on a made-up request tells a bad key (401/403) from a good one (404)
    try {
      await request(`${trimBase(c.baseUrl)}/fal-ai/image-preprocessors/requests/00000000-0000-0000-0000-000000000000/status`, { headers: headersOf(c), timeout: 20_000 })
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) throw new ApiError(`密钥无效（${e.status}）`, e.status)
      if (!(e instanceof ApiError) || !e.status) throw e
    }
    return PRESETS
  },
  async depth(c, model, req, run) {
    const out = await queued(c, model, { image_url: await imageUrl(req.image) }, run)
    const url = depthUrl(out)
    if (!url) throw new ApiError(`模型 ${model} 没有返回深度图`)
    return { files: [{ url, ext: '.png' }] }
  },
}
