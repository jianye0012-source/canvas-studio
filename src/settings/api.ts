import { must, send } from '../platform/gateway/api'

export type ModelKind = 'text' | 'vision' | 'image' | 'image-edit' | 'video' | 'speech' | 'music' | 'sfx' | 'transcribe' | 'depth' | 'embedding'

export interface ChannelModel { id: string; label?: string; kinds: ModelKind[]; enabled: boolean; source: 'fetched' | 'preset' | 'manual'; options?: Record<string, unknown> }
export interface ChannelSecret { apiKey?: string; accessKey?: string; secretKey?: string }
export interface Channel {
  id: string
  name: string
  protocol: string
  baseUrl: string
  enabled: boolean
  headers?: Record<string, string>
  models: ChannelModel[]
  note?: string
  hasKey: boolean
  keyHint: string
  lastTest?: { at: number; ok: boolean; message: string; latencyMs?: number; models?: number }
}
export interface Protocol { id: string; label: string; defaultBaseUrl: string; baseHint?: string; keyFields: ('apiKey' | 'accessKey' | 'secretKey')[]; capabilities: string[]; presets: number }

export const KIND_LABEL: Record<ModelKind, string> = {
  text: '文字', vision: '看图', image: '图片生成', 'image-edit': '图片编辑', video: '视频', speech: '配音', music: '音乐', sfx: '音效', transcribe: '语音识别', depth: '深度', embedding: '向量',
}
export const KINDS = Object.keys(KIND_LABEL) as ModelKind[]

export const SLOT_KIND: Record<string, ModelKind> = { text: 'text', vision: 'vision', agent: 'text', image: 'image', imageEdit: 'image-edit', video: 'video', speech: 'speech', music: 'music', sfx: 'sfx', transcribe: 'transcribe', depth: 'depth' }

export const listProtocols = () => must<{ protocols: Protocol[]; slots: Record<string, string> }>('/api/protocols')
export const listChannels = () => must<{ channels: Channel[]; defaults: Record<string, string>; secretStorage: string }>('/api/channels')
export const createChannel = (body: Partial<Channel> & { secret?: ChannelSecret }) => must<Channel>('/api/channels', send('POST', body))
export const updateChannel = (id: string, body: Partial<Channel> & { secret?: ChannelSecret }) => must<Channel>(`/api/channels/${id}`, send('PATCH', body))
export const deleteChannel = (id: string) => must(`/api/channels/${id}`, { method: 'DELETE' })
export const probeChannel = (body: { id?: string; protocol: string; baseUrl: string; secret: ChannelSecret; headers?: Record<string, string>; models?: ChannelModel[] }) =>
  must<{ ok: boolean; error?: string; latencyMs?: number; count?: number; models?: ChannelModel[] }>('/api/channels/probe', send('POST', body))
export const testChannel = (id: string) => must<{ ok: boolean; error?: string; latencyMs?: number; count?: number; channel: Channel }>(`/api/channels/${id}/test`, { method: 'POST' })
export const pingModel = (id: string, model: string) => must<{ ok: boolean; error?: string; latencyMs?: number; reply?: string }>(`/api/channels/${id}/models/${encodeURIComponent(model)}/ping`, { method: 'POST' })
export const saveDefaults = (d: Record<string, string>) => must<Record<string, string>>('/api/model-defaults', send('PUT', d))

export interface McpServer {
  id: string
  name: string
  transport: 'stdio' | 'http' | 'sse'
  command?: string
  args?: string[]
  cwd?: string
  url?: string
  enabled: boolean
  disabled?: string[]
  note?: string
  hasSecret: boolean
  status: { connected: boolean; tools: number; error?: string }
}
export interface McpSelf { url: string; configJson: string; note: string }

export const listMcp = () => must<{ servers: McpServer[]; self: McpSelf }>('/api/mcp-servers')
export const saveMcp = (body: Partial<McpServer> & { secret?: { env?: Record<string, string>; headers?: Record<string, string> } }, id?: string) =>
  must<McpServer>(id ? `/api/mcp-servers/${id}` : '/api/mcp-servers', send(id ? 'PATCH' : 'POST', body))
export const deleteMcp = (id: string) => must(`/api/mcp-servers/${id}`, { method: 'DELETE' })
export const testMcp = (id: string) => must<{ ok: boolean; error?: string; tools?: { name: string; description: string }[] }>(`/api/mcp-servers/${id}/test`, { method: 'POST' })

export const systemInfo = () => must<{ version: string; dataDir: string; platform: string; node: string; electron: string | null; secretStorage: string }>('/api/system')

/** The desktop shell's bridge (Electron preload); absent in a plain browser. */
export interface UpdateStatus { state: 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'error'; version?: string; percent?: number; message?: string }
export interface DesktopBridge {
  openPath(path: string): Promise<void>
  openExternal(url: string): Promise<void>
  chooseDataDir(): Promise<string | null>
  restart(): Promise<void>
  version: string
  canUpdate: boolean
  checkForUpdate(): Promise<void>
  downloadUpdate(): Promise<void>
  installUpdate(): Promise<void>
  onUpdateStatus(cb: (status: UpdateStatus) => void): () => void
  /** Asks the page to save before the window closes; call closeReady() when it is done. */
  onBeforeClose?(cb: () => void): () => void
  closeReady?(): void
}
export const desktop = (): DesktopBridge | undefined => (window as unknown as { desktop?: DesktopBridge }).desktop
