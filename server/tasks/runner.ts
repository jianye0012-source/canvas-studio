import type { Hono } from 'hono'

import type { Ctx } from '../context'
import { newId, nowMs } from '../db'
import { HttpError, badRequest, errorText, jsonBody, parseJson } from '../http'
import { saveOutput, viewUrl } from '../files'
import { extFromMime, extFromUrl, request, type GenFile, type GenOutput, type Protocol, type RunCtl } from '../channels/protocol'
import { PROTOCOLS, type ChannelStore } from '../channels/store'
import type { DefaultSlot } from '../channels/types'
import { mediaIn } from './media-in'
import { providerVoice } from '../channels/voices'
import { runMediaOp, postProcess, type Post } from './ops'

export type TaskKind = 'image' | 'video' | 'speech' | 'music' | 'sfx' | 'transcribe' | 'depth' | 'media'
export type TaskStatus = 'queued' | 'running' | 'done' | 'failed' | 'cancelled'

export interface TaskInput {
  kind: TaskKind
  model?: string
  params: Record<string, any>
  client?: string
  label?: string
  post?: Post
}

export interface TaskState {
  id: string
  kind: TaskKind
  status: TaskStatus
  progress: number
  note?: string
  outputs: string[]
  text?: string
  meta?: Record<string, unknown>
  error?: string
  model?: string
  label?: string
  created: number
  updated: number
}

interface Live { state: TaskState; input: TaskInput; ctl: AbortController; lane: string }

const LANE_LIMIT = Number(process.env.CANVAS_LANE_LIMIT ?? 3)
const MEDIA_LIMIT = 2

const SLOT: Record<Exclude<TaskKind, 'media'>, DefaultSlot> = { image: 'image', video: 'video', speech: 'speech', music: 'music', sfx: 'sfx', transcribe: 'transcribe', depth: 'depth' }

/** Runs generation tasks against the configured channels and local media operations; pages follow them over the socket. */
export class TaskRunner {
  private live = new Map<string, Live>()
  private queue: string[] = []
  private running = new Map<string, number>()
  private stopping = false

  constructor(private ctx: Ctx, private channels: ChannelStore) {
    // tasks that were running when the app closed cannot be picked up again
    ctx.db.prepare("UPDATE tasks SET status = 'failed', error = '应用关闭时任务中断，请重新生成', updated = ? WHERE status IN ('queued', 'running')").run(nowMs())
  }

  submit(input: TaskInput): TaskState {
    if (this.stopping) throw new HttpError(503, '服务正在关闭')
    if (!input || typeof input !== 'object' || !input.kind) throw badRequest('task needs a kind')
    if (!['image', 'video', 'speech', 'music', 'sfx', 'transcribe', 'depth', 'media'].includes(input.kind)) throw badRequest(`unknown task kind ${input.kind}`)
    const params = input.params ?? {}
    let lane = 'media'
    let model: string | undefined
    if (input.kind !== 'media') {
      const slot: DefaultSlot = input.kind === 'image' && (params.images?.length ?? 0) > 0 ? 'imageEdit' : SLOT[input.kind]
      const ref = this.channels.resolve(input.model, slot)
      model = `${ref.channel.id}::${ref.model.id}`
      lane = ref.channel.id
      const protocol = PROTOCOLS[ref.channel.protocol]
      const fn = protocol[input.kind as keyof Protocol]
      if (typeof fn !== 'function') throw new HttpError(400, `渠道“${ref.channel.name}”（${protocol.label}）不支持${KIND_LABEL[input.kind]}`)
    }
    const now = nowMs()
    const state: TaskState = { id: newId(8), kind: input.kind, status: 'queued', progress: 0, outputs: [], model, label: input.label, created: now, updated: now }
    this.ctx.db.prepare('INSERT INTO tasks (id, kind, status, request, created, updated) VALUES (?, ?, ?, ?, ?, ?)').run(state.id, state.kind, state.status, JSON.stringify({ ...input, model }), now, now)
    this.live.set(state.id, { state, input: { ...input, model, params }, ctl: new AbortController(), lane })
    this.queue.push(state.id)
    this.pump()
    return state
  }

  get(id: string): TaskState | null {
    const live = this.live.get(id)
    if (live) return live.state
    const row = this.ctx.db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as any
    if (!row) return null
    const result = parseJson<Partial<TaskState>>(row.result, {})
    return { id: row.id, kind: row.kind, status: row.status, progress: row.status === 'done' ? 1 : 0, outputs: result.outputs ?? [], text: result.text, meta: result.meta, error: row.error ?? undefined, created: row.created, updated: row.updated }
  }

  cancel(id: string) {
    const live = this.live.get(id)
    if (!live) return false
    if (live.state.status === 'queued') {
      this.queue = this.queue.filter((q) => q !== id)
      this.finish(live, 'cancelled', { error: '已取消' })
    } else live.ctl.abort(new Error('已取消'))
    return true
  }

  activeCount() {
    return [...this.live.values()].filter((l) => l.state.status === 'queued' || l.state.status === 'running').length
  }

  /** Stops the queue and every running task, recording the state before the database closes. */
  stop() {
    this.stopping = true
    this.queue = []
    for (const live of this.live.values()) {
      if (live.state.status === 'queued') {
        live.state.status = 'cancelled'
        this.record(live, 'cancelled', '应用关闭')
        continue
      }
      if (live.state.status === 'running') live.ctl.abort(new Error('应用关闭'))
    }
  }

  /** Writes the final row; during shutdown the database may already be closed, which must not crash the process. */
  private record(live: Live, status: TaskStatus, error?: string) {
    try {
      this.ctx.db.prepare('UPDATE tasks SET status = ?, result = ?, error = ?, updated = ? WHERE id = ?')
        .run(status, JSON.stringify({ outputs: live.state.outputs, text: live.state.text, meta: live.state.meta }), error ?? live.state.error ?? null, nowMs(), live.state.id)
    } catch (e) {
      console.error('[tasks] could not record', live.state.id, errorText(e))
    }
  }

  private limit(lane: string) {
    return lane === 'media' ? MEDIA_LIMIT : LANE_LIMIT
  }

  private pump() {
    for (const id of [...this.queue]) {
      const live = this.live.get(id)
      if (!live) continue
      const busy = this.running.get(live.lane) ?? 0
      if (busy >= this.limit(live.lane)) continue
      this.queue = this.queue.filter((q) => q !== id)
      this.running.set(live.lane, busy + 1)
      void this.run(live).finally(() => {
        this.running.set(live.lane, (this.running.get(live.lane) ?? 1) - 1)
        this.pump()
      })
    }
  }

  private emit(live: Live) {
    live.state.updated = nowMs()
    this.ctx.hub.send('cs-task', live.state, live.input.client || null)
  }

  private finish(live: Live, status: TaskStatus, extra: Partial<TaskState> = {}) {
    // an abort that landed while the last file was written still wins: a cancelled task must not report done
    if (status === 'done' && live.ctl.signal.aborted) status = 'cancelled'
    Object.assign(live.state, extra, { status, progress: status === 'done' ? 1 : live.state.progress })
    this.record(live, status)
    this.emit(live)
    // finished tasks stay readable from the database; keep the live entry a little for late polls
    setTimeout(() => this.live.delete(live.state.id), 10 * 60_000).unref?.()
  }

  private async run(live: Live) {
    live.state.status = 'running'
    this.emit(live)
    const run: RunCtl = {
      signal: live.ctl.signal,
      progress: (value, note) => {
        live.state.progress = Math.max(0, Math.min(1, value))
        if (note) live.state.note = note
        this.emit(live)
      },
      remote: (id) => this.ctx.db.prepare('UPDATE tasks SET remote = ? WHERE id = ?').run(id, live.state.id),
    }
    try {
      const out = live.input.kind === 'media' ? await runMediaOp(this.ctx, live.input.params, run) : await this.generate(live.input, run)
      if (run.signal.aborted) throw new Error('已取消')
      const outputs: string[] = []
      for (const [i, f] of out.files.entries()) {
        if (run.signal.aborted) throw new Error('已取消')
        const saved = await this.store(f, live.input.kind, run)
        outputs.push(saved)
        run.progress(0.9 + (0.1 * (i + 1)) / out.files.length)
      }
      const final = live.input.post ? await postProcess(this.ctx, outputs, live.input.post, run) : outputs
      this.finish(live, 'done', { outputs: final, text: out.text, meta: out.meta })
    } catch (e) {
      const cancelled = live.ctl.signal.aborted
      this.finish(live, cancelled ? 'cancelled' : 'failed', { error: cancelled ? '已取消' : errorText(e) })
    }
  }

  private async generate(input: TaskInput, run: RunCtl): Promise<GenOutput> {
    const ref = this.channels.resolve(input.model)
    const protocol = PROTOCOLS[ref.channel.protocol]
    const conn = this.channels.conn(ref.channel, ref.secret, ref.model)
    const p = input.params
    const m = (urls: unknown) => (Array.isArray(urls) ? urls.filter((u): u is string => typeof u === 'string' && !!u).map((u) => mediaIn(this.ctx, u)) : [])
    const one = (url: unknown) => (typeof url === 'string' && url ? mediaIn(this.ctx, url) : undefined)
    const modelId = ref.model.id
    switch (input.kind) {
      case 'image':
        return protocol.image!(conn, modelId, {
          prompt: String(p.prompt ?? ''), negative: p.negative, images: m(p.images), mask: one(p.mask), width: Number(p.width) || 1024, height: Number(p.height) || 1024,
          count: Math.max(1, Math.min(8, Number(p.count) || 1)), seed: p.seed, quality: p.quality, background: p.background, ratio: p.ratio, resolution: p.resolution,
        }, run)
      case 'video':
        return protocol.video!(conn, modelId, {
          prompt: String(p.prompt ?? ''), negative: p.negative, mode: p.mode ?? (m(p.images).length ? 'i2v' : 't2v'), images: m(p.images), videos: m(p.videos), audios: m(p.audios),
          width: Number(p.width) || 1280, height: Number(p.height) || 720, seconds: Number(p.seconds) || 5, seed: p.seed, ratio: p.ratio, resolution: p.resolution, sound: p.sound, camera: p.camera,
        }, run)
      case 'speech':
        return protocol.speech!(conn, modelId, { text: String(p.text ?? ''), voice: providerVoice(ref.channel.protocol, p.voice), voiceRef: one(p.voiceRef), speed: p.speed, emotion: p.emotion, instructions: p.instructions, lang: p.lang, pitch: p.pitch, volume: p.volume }, run)
      case 'music':
        return protocol.music!(conn, modelId, { prompt: String(p.prompt ?? ''), lyrics: p.lyrics, seconds: p.seconds, instrumental: p.instrumental, reference: one(p.reference) }, run)
      case 'sfx':
        if (protocol.sfx) return protocol.sfx(conn, modelId, { prompt: String(p.prompt ?? ''), seconds: p.seconds }, run)
        return protocol.music!(conn, modelId, { prompt: `Sound effect: ${p.prompt}`, seconds: p.seconds, instrumental: true }, run)
      case 'transcribe':
        return protocol.transcribe!(conn, modelId, { audio: one(p.audio)!, lang: p.lang }, run)
      case 'depth':
        if (!one(p.image)) throw new Error('depth needs an image')
        return protocol.depth!(conn, modelId, { image: one(p.image)! }, run)
      default:
        throw new Error(`unknown kind ${input.kind}`)
    }
  }

  /** Puts a generated file in the output folder and returns its view URL. */
  private async store(f: GenFile, kind: TaskKind, run: RunCtl): Promise<string> {
    if (f.data) return viewUrl(saveOutput(this.ctx, f.data, f.ext || '.bin', kind))
    if (f.url) {
      if (f.url.startsWith('/api/view')) return f.url
      const res = await request(f.url, { signal: run.signal, timeout: 600_000 })
      const data = Buffer.from(await res.arrayBuffer())
      const mime = res.headers.get('content-type') ?? ''
      const ext = mime && !mime.includes('octet-stream') ? extFromMime(mime, extFromUrl(f.url, f.ext)) : extFromUrl(f.url, f.ext)
      return viewUrl(saveOutput(this.ctx, data, ext, kind))
    }
    throw new Error('empty output')
  }
}

const KIND_LABEL: Record<TaskKind, string> = { image: '图片生成', video: '视频生成', speech: '配音', music: '音乐生成', sfx: '音效生成', transcribe: '语音识别', depth: '深度估计', media: '本地处理' }

export function taskRoutes(app: Hono, runner: TaskRunner) {
  app.post('/api/tasks', async (c) => c.json(runner.submit((await jsonBody(c)) as TaskInput)))
  app.get('/api/tasks', (c) => {
    const ids = (c.req.query('ids') ?? '').split(',').filter(Boolean).slice(0, 200)
    return c.json({ tasks: ids.map((id) => runner.get(id)).filter(Boolean), active: runner.activeCount() })
  })
  app.get('/api/tasks/:id', (c) => {
    const t = runner.get(c.req.param('id'))
    if (!t) throw new HttpError(404, 'task not found')
    return c.json(t)
  })
  app.post('/api/tasks/:id/cancel', (c) => c.json({ ok: runner.cancel(c.req.param('id')) }))
}
