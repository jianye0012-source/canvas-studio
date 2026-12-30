import type { Ctx } from '../context'
import { kvGet, kvSet, newId, nowMs, tx } from '../db'
import { HttpError, errorText, parseJson } from '../http'
import { assertEndpoint } from '../guard'
import { inferKinds } from './infer'
import { anthropic } from './protocols/anthropic'
import { ark } from './protocols/ark'
import { dashscope } from './protocols/dashscope'
import { gemini } from './protocols/gemini'
import { kling } from './protocols/kling'
import { minimax } from './protocols/minimax'
import { fal } from './protocols/fal'
import { openai } from './protocols/openai'
import { runninghub } from './protocols/runninghub'
import { toumingren } from './protocols/toumingren'
import type { Conn, Protocol } from './protocol'
import {
  MODEL_KINDS, REF_SEP, SLOT_KINDS, refOf, splitRef,
  type Channel, type ChannelModel, type ChannelSecret, type ChannelView, type DefaultSlot, type FetchedModel, type ModelKind, type ModelRef, type ProtocolId,
} from './types'

export const PROTOCOLS: Record<ProtocolId, Protocol> = { openai, anthropic, gemini, ark, dashscope, kling, minimax, fal, runninghub, toumingren }

export const protocolOf = (id: string): Protocol => {
  const p = PROTOCOLS[id as ProtocolId]
  if (!p) throw new HttpError(400, `未知协议：${id}`)
  return p
}

function hint(s: ChannelSecret) {
  // Only the tail of the key is shown, enough to tell keys apart without revealing the front.
  const k = s.apiKey || s.accessKey || ''
  return k ? k.slice(-4) : ''
}

interface Row { id: string; data: string; secret: string; pos: number }

export class ChannelStore {
  constructor(private ctx: Ctx) {}

  private rows(): Row[] {
    return this.ctx.db.prepare('SELECT id, data, secret, pos FROM channels ORDER BY pos').all() as unknown as Row[]
  }

  private secretOf(row: Row): ChannelSecret {
    const plain = this.ctx.secrets.decrypt(row.secret)
    return parseJson<ChannelSecret>(plain, {})
  }

  list(): ChannelView[] {
    return this.rows().map((r) => {
      const ch = parseJson<Channel>(r.data, {} as Channel)
      const s = this.secretOf(r)
      return { ...ch, hasKey: !!(s.apiKey || (s.accessKey && s.secretKey)), keyHint: hint(s) }
    })
  }

  get(id: string): { channel: Channel; secret: ChannelSecret } | null {
    const row = this.ctx.db.prepare('SELECT id, data, secret, pos FROM channels WHERE id = ?').get(id) as Row | undefined
    if (!row) return null
    return { channel: parseJson<Channel>(row.data, {} as Channel), secret: this.secretOf(row) }
  }

  view(id: string): ChannelView {
    const v = this.list().find((c) => c.id === id)
    if (!v) throw new HttpError(404, '渠道不存在')
    return v
  }

  private save(ch: Channel, secret?: ChannelSecret) {
    const db = this.ctx.db
    // data and secret are one row: a half-written channel would leave the UI showing a key that is not there.
    tx(db, () => {
      const now = nowMs()
      const exists = db.prepare('SELECT 1 FROM channels WHERE id = ?').get(ch.id)
      if (exists) {
        db.prepare('UPDATE channels SET data = ?, updated = ? WHERE id = ?').run(JSON.stringify(ch), now, ch.id)
        if (secret) db.prepare('UPDATE channels SET secret = ? WHERE id = ?').run(this.ctx.secrets.encrypt(JSON.stringify(secret)), ch.id)
      } else {
        const pos = ((db.prepare('SELECT MAX(pos) AS m FROM channels').get() as { m: number | null }).m ?? 0) + 1
        db.prepare('INSERT INTO channels (id, data, secret, pos, created, updated) VALUES (?, ?, ?, ?, ?, ?)')
          .run(ch.id, JSON.stringify(ch), this.ctx.secrets.encrypt(JSON.stringify(secret ?? {})), pos, now, now)
      }
    })
  }

  create(input: Partial<Channel> & { secret?: ChannelSecret }): ChannelView {
    const protocol = protocolOf(String(input.protocol ?? 'openai'))
    if (input.baseUrl) assertEndpoint(String(input.baseUrl).trim())
    const ch: Channel = {
      id: newId(6),
      name: String(input.name || protocol.label),
      protocol: protocol.id,
      baseUrl: String(input.baseUrl || protocol.defaultBaseUrl).trim(),
      enabled: input.enabled !== false,
      headers: input.headers ?? {},
      models: normalizeModels(input.models ?? [], protocol.id),
      note: input.note ?? '',
    }
    this.save(ch, cleanSecret(input.secret ?? {}))
    this.autoAssign()
    return this.view(ch.id)
  }

  update(id: string, patch: Partial<Channel> & { secret?: ChannelSecret }): ChannelView {
    const cur = this.get(id)
    if (!cur) throw new HttpError(404, '渠道不存在')
    const ch: Channel = { ...cur.channel }
    if (patch.name !== undefined) ch.name = String(patch.name)
    if (patch.protocol !== undefined) ch.protocol = protocolOf(patch.protocol).id
    if (patch.baseUrl !== undefined) {
      assertEndpoint(String(patch.baseUrl).trim() || 'http://127.0.0.1')
      ch.baseUrl = String(patch.baseUrl).trim()
    }
    if (patch.enabled !== undefined) ch.enabled = !!patch.enabled
    if (patch.headers !== undefined) ch.headers = patch.headers
    if (patch.note !== undefined) ch.note = patch.note
    if (patch.models !== undefined) ch.models = normalizeModels(patch.models, ch.protocol)
    // an empty secret field keeps the stored one; only filled fields replace it
    const secret = patch.secret ? { ...cur.secret, ...cleanSecret(patch.secret) } : undefined
    this.save(ch, secret)
    this.autoAssign()
    return this.view(id)
  }

  remove(id: string) {
    const db = this.ctx.db
    // Deleting a channel and dropping it from the default slots must not be split: a default pointing at a removed
    // channel would make every canvas request fail to resolve a model.
    tx(db, () => {
      db.prepare('DELETE FROM channels WHERE id = ?').run(id)
      const defaults = this.defaults()
      let changed = false
      for (const [slot, ref] of Object.entries(defaults)) if (ref && ref.startsWith(`${id}${REF_SEP}`)) { delete defaults[slot as DefaultSlot]; changed = true }
      if (changed) kvSet(db, 'model-defaults', defaults)
    })
  }

  reorder(ids: string[]) {
    tx(this.ctx.db, () => ids.forEach((id, i) => this.ctx.db.prepare('UPDATE channels SET pos = ? WHERE id = ?').run(i + 1, id)))
  }

  conn(ch: Channel, secret: ChannelSecret, model?: ChannelModel): Conn {
    return { baseUrl: ch.baseUrl, headers: ch.headers ?? {}, secret, options: model?.options ?? {} }
  }

  /** Lists the provider's models with the given (possibly unsaved) settings. */
  async probe(protocolId: string, baseUrl: string, secret: ChannelSecret, headers: Record<string, string> = {}) {
    assertEndpoint(baseUrl || 'http://127.0.0.1')
    const protocol = protocolOf(protocolId)
    const started = Date.now()
    const conn: Conn = { baseUrl: baseUrl || protocol.defaultBaseUrl, headers, secret, options: {} }
    const fetched = await protocol.listModels(conn)
    const ids = new Set(fetched.map((m) => m.id))
    const extra = (protocol.presets ?? []).filter((p) => !ids.has(p.id))
    return { latencyMs: Date.now() - started, models: [...fetched, ...extra] }
  }

  /** Tests a saved channel, merges the fetched models into its list and records the outcome. */
  async test(id: string, opts: { merge?: boolean } = {}) {
    const cur = this.get(id)
    if (!cur) throw new HttpError(404, '渠道不存在')
    const { channel } = cur
    try {
      const { latencyMs, models } = await this.probe(channel.protocol, channel.baseUrl, cur.secret, channel.headers)
      if (opts.merge !== false) channel.models = mergeModels(channel.models, models, channel.protocol)
      channel.lastTest = { at: nowMs(), ok: true, message: `连接成功，获取到 ${models.length} 个模型`, latencyMs, models: models.length }
      this.save(channel)
      return { ok: true, latencyMs, count: models.length, channel: this.view(id) }
    } catch (e) {
      channel.lastTest = { at: nowMs(), ok: false, message: errorText(e) }
      this.save(channel)
      return { ok: false, error: errorText(e), channel: this.view(id) }
    }
  }

  defaults(): Partial<Record<DefaultSlot, string>> {
    return kvGet(this.ctx.db, 'model-defaults', {})
  }

  /** The models a slot can use: its own kind, plus the fallbacks the picker offers (image for editing, music for sfx). */
  private candidates(slot: DefaultSlot) {
    const list = this.catalog(SLOT_KINDS[slot])
    if (list.length) return list
    if (slot === 'imageEdit') return this.catalog('image')
    if (slot === 'sfx') return this.catalog('music')
    return list
  }

  /**
   * Fills every slot that has a usable model, and replaces the ones pointing at a model that is gone. Runs after a
   * channel is saved, so pulling a model list is enough to get a working setup without visiting 默认模型.
   */
  autoAssign() {
    const next = { ...this.defaults() }
    let changed = false
    for (const slot of Object.keys(SLOT_KINDS) as DefaultSlot[]) {
      const list = this.candidates(slot)
      if (!list.length) continue
      const current = next[slot]
      if (current && list.some((m) => m.ref === current)) continue
      next[slot] = list[0].ref
      changed = true
    }
    if (changed) this.setDefaults(next)
    return next
  }

  setDefaults(next: Partial<Record<DefaultSlot, string>>) {
    const clean: Partial<Record<DefaultSlot, string>> = {}
    for (const slot of Object.keys(SLOT_KINDS) as DefaultSlot[]) if (typeof next[slot] === 'string' && next[slot]) clean[slot] = next[slot]
    kvSet(this.ctx.db, 'model-defaults', clean)
    return clean
  }

  /** Every enabled model of every enabled channel, flat, for the canvas menus. */
  catalog(kind?: ModelKind) {
    const out: { ref: string; channel: string; channelName: string; protocol: ProtocolId; id: string; label: string; kinds: ModelKind[]; options?: Record<string, unknown> }[] = []
    for (const ch of this.list()) {
      if (!ch.enabled) continue
      for (const m of ch.models) {
        if (!m.enabled || (kind && !m.kinds.includes(kind))) continue
        out.push({ ref: refOf(ch.id, m.id), channel: ch.id, channelName: ch.name, protocol: ch.protocol, id: m.id, label: m.label || m.id, kinds: m.kinds, options: m.options })
      }
    }
    return out
  }

  /** Finds the channel, model and secret behind a "channel::model" reference, or the default for a slot. */
  resolve(ref: string | undefined, slot?: DefaultSlot): ModelRef {
    let target = ref
    if (!target || !splitRef(target)) {
      target = slot ? this.defaults()[slot] : undefined
      if (!target && slot) {
        const kind = SLOT_KINDS[slot]
        target = this.catalog(kind)[0]?.ref
        if (!target && slot === 'imageEdit') target = this.catalog('image')[0]?.ref
      }
    }
    const parts = target ? splitRef(target) : null
    if (!parts) throw new HttpError(400, slot ? `还没有可用的${SLOT_LABEL[slot]}模型：请在“模型渠道”里添加渠道并启用模型` : '没有指定模型')
    const cur = this.get(parts[0])
    if (!cur) throw new HttpError(400, `模型所在的渠道已被删除：${target}`)
    if (!cur.channel.enabled) throw new HttpError(400, `渠道“${cur.channel.name}”已停用`)
    const model = cur.channel.models.find((m) => m.id === parts[1]) ?? { id: parts[1], kinds: inferKinds(parts[1], cur.channel.protocol), enabled: true, source: 'manual' as const }
    return { channel: cur.channel, model, secret: cur.secret }
  }
}

export const SLOT_LABEL: Record<DefaultSlot, string> = {
  text: '文字', vision: '看图（视觉）', agent: 'Agent', image: '图片生成', imageEdit: '图片编辑', video: '视频', speech: '配音', music: '音乐', sfx: '音效', transcribe: '语音识别', depth: '深度',
}

function cleanSecret(s: ChannelSecret): ChannelSecret {
  const out: ChannelSecret = {}
  for (const k of ['apiKey', 'accessKey', 'secretKey'] as const) if (typeof s[k] === 'string' && s[k]!.trim()) out[k] = s[k]!.trim()
  return out
}

function normalizeModels(list: unknown[], protocol?: ProtocolId): ChannelModel[] {
  const seen = new Set<string>()
  const out: ChannelModel[] = []
  for (const raw of list as Partial<ChannelModel>[]) {
    const id = String(raw?.id ?? '').trim()
    if (!id || seen.has(id)) continue
    seen.add(id)
    const kinds = (Array.isArray(raw.kinds) ? raw.kinds : inferKinds(id, protocol)).filter((k): k is ModelKind => MODEL_KINDS.includes(k as ModelKind))
    out.push({ id, label: raw.label ? String(raw.label) : undefined, kinds: kinds.length ? kinds : ['text'], enabled: raw.enabled !== false, source: raw.source ?? 'manual', ...(raw.options ? { options: raw.options } : {}) })
  }
  return out
}

/** Keeps the user's choices for models already listed; adds new ones. Embedding models start off. */
export function mergeModels(current: ChannelModel[], fetched: FetchedModel[], protocol: ProtocolId): ChannelModel[] {
  const byId = new Map(current.map((m) => [m.id, m]))
  const out: ChannelModel[] = [...current]
  for (const f of fetched) {
    if (byId.has(f.id)) continue
    const kinds = f.kinds ?? inferKinds(f.id, protocol)
    out.push({ id: f.id, label: f.label, kinds, enabled: !kinds.includes('embedding'), source: 'fetched', ...(f.options ? { options: f.options } : {}) })
  }
  return out
}
