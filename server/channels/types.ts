/** What a model can be used for. A model can have several kinds (a chat model that also reads pictures is text + vision). */
export type ModelKind = 'text' | 'vision' | 'image' | 'image-edit' | 'video' | 'speech' | 'music' | 'sfx' | 'transcribe' | 'depth' | 'embedding'

export const MODEL_KINDS: ModelKind[] = ['text', 'vision', 'image', 'image-edit', 'video', 'speech', 'music', 'sfx', 'transcribe', 'depth', 'embedding']

export type ProtocolId = 'openai' | 'anthropic' | 'gemini' | 'ark' | 'dashscope' | 'kling' | 'minimax' | 'fal' | 'runninghub' | 'toumingren'

export interface ChannelModel {
  /** the model id the provider expects */
  id: string
  /** shown in menus; the id when empty */
  label?: string
  kinds: ModelKind[]
  enabled: boolean
  /** fetched from the provider's model list, a built-in preset of the protocol, or typed in by the user */
  source: 'fetched' | 'preset' | 'manual'
  /** per-model tweaks: video durations, sizes, which endpoint flavour to use */
  options?: Record<string, unknown>
}

export interface Channel {
  id: string
  name: string
  protocol: ProtocolId
  baseUrl: string
  enabled: boolean
  /** extra request headers, e.g. for a relay */
  headers?: Record<string, string>
  models: ChannelModel[]
  note?: string
  /** last test: when and how it went */
  lastTest?: { at: number; ok: boolean; message: string; latencyMs?: number; models?: number }
}

/** The secret part of a channel: an API key, or for Kling an access key and a secret key. */
export interface ChannelSecret { apiKey?: string; accessKey?: string; secretKey?: string }

export interface ChannelView extends Channel { hasKey: boolean; keyHint: string }

/** A model in a channel, addressed from the canvas as "channelId::modelId". */
export interface ModelRef { channel: Channel; model: ChannelModel; secret: ChannelSecret }

export const REF_SEP = '::'
export const refOf = (channelId: string, modelId: string) => `${channelId}${REF_SEP}${modelId}`
export function splitRef(ref: string): [string, string] | null {
  const i = ref.indexOf(REF_SEP)
  return i > 0 ? [ref.slice(0, i), ref.slice(i + REF_SEP.length)] : null
}

/** The function a default model is picked for in Settings. */
export type DefaultSlot = 'text' | 'vision' | 'agent' | 'image' | 'imageEdit' | 'video' | 'speech' | 'music' | 'sfx' | 'transcribe' | 'depth'

export const SLOT_KINDS: Record<DefaultSlot, ModelKind> = {
  text: 'text', vision: 'vision', agent: 'text', image: 'image', imageEdit: 'image-edit', video: 'video', speech: 'speech', music: 'music', sfx: 'sfx', transcribe: 'transcribe', depth: 'depth',
}

export interface FetchedModel { id: string; label?: string; kinds?: ModelKind[]; options?: Record<string, unknown> }
