/**
 * A node's model field is a channel model ("channelId::modelId") or a default placeholder: "@image", "@video", "@speech",
 * "@music", "@sfx" stand for the default model of that function, chosen in 模型渠道 → 默认模型.
 */
export const DEFAULTS = ['@image', '@video', '@speech', '@music', '@sfx'] as const
export type DefaultRef = typeof DEFAULTS[number]

export const isDefaultRef = (id: string): id is DefaultRef => (DEFAULTS as readonly string[]).includes(id)

/** ComfyReel's local model ids, as old projects and starters carry them. */
const LEGACY: Record<string, DefaultRef> = {
  'qwen-image-2.1': '@image', 'z-image-turbo': '@image', 'minimax-h3': '@video', kokoro: '@speech', 'index-tts': '@speech', cosyvoice: '@speech', 'ace-step': '@music', 'stable-audio': '@sfx',
}

export const normalizeModel = (id: string | undefined, fallback: DefaultRef): string => {
  if (!id) return fallback
  return LEGACY[id] ?? id
}

/** The model to send with a task: a channel ref as it is; a placeholder or nothing leaves the server to pick the default. */
export function realModel(id: string | undefined, _kind?: string): string | undefined {
  if (!id || id.startsWith('@') || LEGACY[id]) return undefined
  return id.includes('::') ? id : undefined
}

/** The audio function a model field stands for. */
export function audioKind(id: string | undefined, caps?: string[]): 'speech' | 'music' | 'sfx' {
  const n = normalizeModel(id, '@speech')
  if (n === '@music') return 'music'
  if (n === '@sfx') return 'sfx'
  if (n === '@speech') return 'speech'
  if (caps?.includes('speech')) return 'speech'
  if (caps?.includes('sfx')) return 'sfx'
  if (caps?.includes('music')) return 'music'
  return 'speech'
}
