import { ApiError, jsonInit, nearestRatio, pickDuration, poll, requestJson, trimBase, type Conn, type Protocol } from '../protocol'
import type { FetchedModel } from '../types'
import { authHeaders, listOpenAiModels, openaiChat } from './openai'
import { inferKinds } from '../infer'

/** MiniMax (海螺): chat, Hailuo video, image-01, speech and music. */
const PRESETS: FetchedModel[] = [
  { id: 'MiniMax-M2', label: 'MiniMax M2', kinds: ['text'] },
  { id: 'MiniMax-Text-01', label: 'MiniMax Text 01', kinds: ['text'] },
  { id: 'MiniMax-VL-01', label: 'MiniMax VL 01', kinds: ['text', 'vision'] },
  { id: 'MiniMax-Hailuo-2.3', label: '海螺 2.3', kinds: ['video'] },
  { id: 'MiniMax-Hailuo-02', label: '海螺 02', kinds: ['video'] },
  { id: 'T2V-01-Director', label: '海螺 导演版文生视频', kinds: ['video'] },
  { id: 'I2V-01-Director', label: '海螺 导演版图生视频', kinds: ['video'] },
  { id: 'S2V-01', label: '海螺 主体参考视频', kinds: ['video'] },
  { id: 'image-01', label: 'MiniMax image-01', kinds: ['image', 'image-edit'] },
  { id: 'speech-2.6-hd', label: '语音 2.6 HD', kinds: ['speech'] },
  { id: 'speech-2.6-turbo', label: '语音 2.6 Turbo', kinds: ['speech'] },
  { id: 'speech-02-hd', label: '语音 02 HD', kinds: ['speech'] },
  { id: 'music-2.0', label: '音乐 2.0', kinds: ['music'] },
  { id: 'music-1.5', label: '音乐 1.5', kinds: ['music'] },
]

const base = (c: Conn) => trimBase(c.baseUrl).replace(/\/v1$/, '')

/** MiniMax answers HTTP 200 with base_resp.status_code set on errors. */
function check(data: any) {
  const code = data?.base_resp?.status_code
  if (code !== undefined && code !== 0) throw new ApiError(`${data.base_resp.status_msg ?? '请求失败'} (${code})`)
  return data
}

const hexAudio = (hex: string) => Buffer.from(hex, 'hex')

export const minimax: Protocol = {
  id: 'minimax',
  label: 'MiniMax 海螺',
  defaultBaseUrl: 'https://api.minimaxi.com/v1',
  baseHint: '国内 https://api.minimaxi.com/v1，海外 https://api.minimax.io/v1',
  keyFields: ['apiKey'],
  presets: PRESETS,
  async listModels(c) {
    try {
      const listed = await listOpenAiModels(`${base(c)}/v1`, authHeaders(c))
      if (listed.length) {
        const ids = new Set(listed.map((m) => m.id))
        return [...listed.map((m) => ({ ...m, kinds: PRESETS.find((p) => p.id === m.id)?.kinds ?? inferKinds(m.id, 'minimax') })), ...PRESETS.filter((p) => !ids.has(p.id))]
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) throw e
    }
    const probe = await requestJson(`${base(c)}/v1/query/video_generation?task_id=0`, { headers: authHeaders(c), timeout: 20_000 })
    const code = probe?.base_resp?.status_code
    if (code === 1004 || code === 2049) throw new ApiError(`密钥无效：${probe.base_resp.status_msg} (${code})`)
    return PRESETS
  },
  chat: (c, model, req) => openaiChat(`${base(c)}/v1`, authHeaders(c), model, req),
  async image(c, model, req, run) {
    const body: Record<string, unknown> = {
      model, prompt: req.prompt, n: Math.min(9, Math.max(1, req.count)), response_format: 'base64',
      aspect_ratio: nearestRatio(req.width, req.height, ['1:1', '16:9', '4:3', '3:2', '2:3', '3:4', '9:16', '21:9']),
    }
    if (req.images[0]) body.subject_reference = [{ type: 'character', image_file: await req.images[0].dataUrl() }]
    if (req.seed !== undefined && req.seed >= 0) body.seed = req.seed
    const data = check(await requestJson(`${base(c)}/v1/image_generation`, { ...jsonInit('POST', body, authHeaders(c), run.signal), timeout: 600_000 }))
    const files = (data.data?.image_base64 ?? []).map((s: string) => ({ data: Buffer.from(s, 'base64'), ext: '.jpg' }))
    if (!files.length) throw new ApiError('没有返回图片')
    return { files }
  },
  async video(c, model, req, run) {
    const body: Record<string, unknown> = { model, prompt: req.prompt, prompt_optimizer: false }
    const hailuo = /Hailuo/i.test(model)
    if (hailuo) {
      body.duration = pickDuration(req.seconds, [6, 10])
      body.resolution = /1080/.test(req.resolution ?? '') && body.duration === 6 ? '1080P' : '768P'
    }
    if (/^S2V/.test(model) || (req.mode === 'ref' && req.images[0])) {
      body.model = 'S2V-01'
      body.subject_reference = [{ type: 'character', image: [await req.images[0].dataUrl()] }]
    } else if (req.images[0]) {
      body.first_frame_image = await req.images[0].dataUrl()
      if (req.mode === 'flf' && req.images[1]) body.last_frame_image = await req.images[1].dataUrl()
    }
    const job = check(await requestJson(`${base(c)}/v1/video_generation`, { ...jsonInit('POST', body, authHeaders(c), run.signal), timeout: 120_000 }))
    if (!job.task_id) throw new ApiError('没有返回任务 id')
    run.remote(job.task_id)
    const done = await poll(async () => {
      const s = check(await requestJson(`${base(c)}/v1/query/video_generation?task_id=${job.task_id}`, { headers: authHeaders(c), signal: run.signal, timeout: 60_000 }))
      if (s.status === 'Success') return s
      if (s.status === 'Fail') throw new ApiError('视频生成失败')
      return null
    }, run, { everyMs: 5000 })
    const file = check(await requestJson(`${base(c)}/v1/files/retrieve?file_id=${done.file_id}`, { headers: authHeaders(c), signal: run.signal, timeout: 60_000 }))
    const url = file.file?.download_url
    if (!url) throw new ApiError('没有返回视频地址')
    return { files: [{ url, ext: '.mp4' }] }
  },
  async speech(c, model, req, run) {
    const body = {
      model, text: req.text, stream: false,
      voice_setting: {
        voice_id: req.voice || 'male-qn-qingse', speed: req.speed ?? 1, vol: req.volume ?? 1, pitch: req.pitch ?? 0,
        ...(req.emotion && ['happy', 'sad', 'angry', 'fearful', 'disgusted', 'surprised', 'calm', 'neutral'].includes(req.emotion) ? { emotion: req.emotion } : {}),
      },
      audio_setting: { format: 'mp3', sample_rate: 32000, bitrate: 128000, channel: 1 },
      ...(req.lang ? { language_boost: req.lang === 'zh' ? 'Chinese' : req.lang === 'en' ? 'English' : 'auto' } : {}),
    }
    const data = check(await requestJson(`${base(c)}/v1/t2a_v2`, { ...jsonInit('POST', body, authHeaders(c), run.signal), timeout: 300_000 }))
    if (!data.data?.audio) throw new ApiError('没有返回音频')
    return { files: [{ data: hexAudio(data.data.audio), ext: '.mp3' }] }
  },
  async music(c, model, req, run) {
    const body = {
      model, prompt: req.prompt.slice(0, 2000),
      lyrics: (req.lyrics?.trim() || (req.instrumental ? '[Instrumental]' : '[Intro]\n[Instrumental]')).slice(0, 3000),
      audio_setting: { format: 'mp3', sample_rate: 44100, bitrate: 256000 },
    }
    const data = check(await requestJson(`${base(c)}/v1/music_generation`, { ...jsonInit('POST', body, authHeaders(c), run.signal), timeout: 600_000 }))
    if (!data.data?.audio) throw new ApiError('没有返回音乐')
    return { files: [{ data: hexAudio(data.data.audio), ext: '.mp3' }] }
  },
}
