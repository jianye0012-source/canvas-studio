import { create } from 'zustand'

import { call } from '../platform/gateway/api'
import { t } from '../platform/i18n'
import { normalizeModel } from './modelRef'

export type Kind = 'text' | 'image' | 'video' | 'audio' | 'group' | 'script' | 'director3d' | 'memo' | 'style'

export type MediaKind = 'image' | 'video' | 'audio'

/** What a channel model can do, as the server tags it. */
export type Capability = 'text' | 'vision' | 'image' | 'image-edit' | 'video' | 'speech' | 'music' | 'sfx' | 'transcribe' | 'embedding'

export interface ModelDef {
  /** "channelId::modelId" */
  id: string
  kind: Kind
  label: string
  desc: string
  eta: number
  caps: Capability[]
  protocol: string
  channelName: string
  refs?: Partial<Record<'image' | 'video' | 'audio', number>>
  durations?: [number, number]
  modes?: VideoMode[]
  options?: Record<string, unknown>
}

interface CatalogEntry { ref: string; channel: string; channelName: string; protocol: string; id: string; label: string; kinds: Capability[]; options?: Record<string, unknown> }

/** The enabled models of every channel, refreshed from the server; empty until loadModels() is back. */
export const MODELS: ModelDef[] = []

interface ModelsState { at: number; defaults: Record<string, string>; error: string }

export const useModelCheck = create<ModelsState>(() => ({ at: 0, defaults: {}, error: '' }))

export const useModelsChecked = () => useModelCheck((c) => c.at > 0)

const DURATIONS: [RegExp, [number, number]][] = [
  [/seedance-1-5/, [4, 12]], [/seedance/, [5, 10]], [/kling/, [5, 10]], [/hailuo/i, [6, 10]], [/veo/, [4, 8]], [/sora/, [4, 12]], [/wan2\.5/, [5, 10]], [/wan/, [5, 5]],
]

function kindOf(caps: Capability[]): Kind | null {
  if (caps.includes('video')) return 'video'
  if (caps.includes('image') || caps.includes('image-edit')) return 'image'
  if (caps.includes('speech') || caps.includes('music') || caps.includes('sfx')) return 'audio'
  if (caps.includes('text')) return 'text'
  return null
}

function toDef(e: CatalogEntry): ModelDef | null {
  const kind = kindOf(e.kinds)
  if (!kind) return null
  const opt = e.options ?? {}
  const durations = Array.isArray(opt.durations) && opt.durations.length ? [Math.min(...(opt.durations as number[])), Math.max(...(opt.durations as number[]))] as [number, number]
    : kind === 'video' ? DURATIONS.find(([re]) => re.test(e.id.toLowerCase()))?.[1] ?? [5, 10] : undefined
  return {
    id: e.ref, kind, label: e.label || e.id, desc: e.channelName, eta: kind === 'video' ? 120 : kind === 'image' ? 25 : 20, caps: e.kinds, protocol: e.protocol, channelName: e.channelName,
    refs: kind === 'image' ? { image: e.kinds.includes('image-edit') ? Number(opt.maxRefs ?? 9) : 0 } : kind === 'video' ? { image: 9, video: 3, audio: 3 } : undefined,
    durations, options: opt,
  }
}

let loading: Promise<void> | null = null

export function loadModels(): Promise<void> {
  loading ??= (async () => {
    try {
      const body = await call<{ models: CatalogEntry[]; defaults: Record<string, string> }>('/api/models')
      const defs = (body?.models ?? []).map(toDef).filter((d): d is ModelDef => !!d)
      MODELS.splice(0, MODELS.length, ...defs)
      useModelCheck.setState({ at: Date.now(), defaults: body?.defaults ?? {}, error: '' })
    } catch (e) {
      useModelCheck.setState({ at: Date.now(), error: e instanceof Error ? e.message : String(e) })
    }
  })().finally(() => { loading = null })
  return loading
}

/** Reloads the catalog when channels may have changed (a menu opens). */
export function recheckModels() {
  if (Date.now() - useModelCheck.getState().at > 5000) void loadModels()
}

export const unreachableNames = (): string[] => []

/** The model behind a node's model field: its ref, or the default model of its kind when the field is empty. */
const SLOTS: Record<string, { slot: string; cap: Capability }> = {
  '@image': { slot: 'image', cap: 'image' }, '@video': { slot: 'video', cap: 'video' }, '@speech': { slot: 'speech', cap: 'speech' },
  '@music': { slot: 'music', cap: 'music' }, '@sfx': { slot: 'sfx', cap: 'sfx' },
}

export const modelOf = (id: string): ModelDef | undefined => {
  const slot = SLOTS[id]
  if (slot) {
    const ref = useModelCheck.getState().defaults[slot.slot]
    return MODELS.find((m) => m.id === ref) ?? MODELS.find((m) => m.caps.includes(slot.cap)) ?? (slot.cap === 'sfx' ? MODELS.find((m) => m.caps.includes('music')) : undefined)
  }
  return MODELS.find((m) => m.id === id)
}

/** The default model ref the server would use for a slot. */
export const defaultModel = (slot: 'text' | 'vision' | 'agent' | 'image' | 'imageEdit' | 'video' | 'speech' | 'music' | 'sfx' | 'transcribe') => useModelCheck.getState().defaults[slot] ?? ''

/** A model's family, for prompt conventions: models that edit pictures take references in the prompt as "image 1". */
export const likeOf = (id: string) => {
  if (id === '@speech' || id === '@music' || id === '@sfx') return id.slice(1)
  const m = modelOf(id)
  if (!m) return id.startsWith('@') ? id.slice(1) : id
  if (m.kind === 'image') return m.caps.includes('image-edit') ? 'edit' : 'generate'
  if (m.kind === 'audio') return m.caps.includes('speech') ? 'speech' : m.caps.includes('sfx') ? 'sfx' : 'music'
  return m.kind
}

export const customOf = (_id: string): undefined => undefined
export const customModels = (_kind?: Kind): ModelDef[] => []
export const takesLoras = (_id: string) => false
export const loraBase = (_family: string | null): string | undefined => undefined

export const missingIn = (_graph: string): string[] => []
export const sfxMissing = (): string | undefined => (modelsFor('audio').some((m) => m.caps.includes('sfx') || m.caps.includes('music')) ? undefined : t('models.noChannelModel', t('models.cap.sfx')))
export const stemMissing = (): string | undefined => undefined
export const installed = (id: string) => !id || !!modelOf(id)

/** Speech models; the first is the default. */
export const speechModels = () => MODELS.filter((m) => m.caps.includes('speech'))
export const musicModels = () => MODELS.filter((m) => m.caps.includes('music'))
export const sfxModels = () => MODELS.filter((m) => m.caps.includes('sfx') || m.caps.includes('music'))

/** Whether a model field reads text aloud (a speech model or the default speech placeholder). */
export const isSpeech = (id: string) => likeOf(normalizeModel(id, '@speech')) === 'speech'

/** Voice cloning from a sample: none of the cloud channels does it through one common API yet. */
export const isClone = (_id: string) => false

export const cloneModel = (saved?: string) => (saved && modelOf(saved) ? saved : defaultModel('speech') || speechModels()[0]?.id || '')

export function modelsFor(kind: Kind): ModelDef[] {
  return MODELS.filter((m) => m.kind === kind)
}

export const VIDEO_MODES = ['text', 'image', 'frames', 'imageRef', 'videoRef', 'audioRef', 'talking', 'reference', 'keyframes', 'long'] as const
export type VideoMode = typeof VIDEO_MODES[number]

export const CAMERA_PROMPTS: Record<string, string> = {
  '': '',
  static: 'static locked-off camera',
  pushIn: 'slow push-in toward the subject',
  pullOut: 'slow pull-back revealing the scene',
  panLeft: 'camera pans left',
  panRight: 'camera pans right',
  tiltUp: 'camera tilts up',
  tiltDown: 'camera tilts down',
  orbit: 'camera orbits around the subject',
  tracking: 'tracking shot following the subject',
  crane: 'crane shot rising up over the scene',
  handheld: 'handheld camera with natural shake',
  truckLeft: 'camera trucks sideways to the left, keeping the subject in frame',
  truckRight: 'camera trucks sideways to the right, keeping the subject in frame',
  craneDown: 'crane shot descending from high above down to eye level',
  pedestalUp: 'camera rises straight up on a pedestal, level and steady',
  dollyZoom: 'dolly zoom: the camera moves back while the lens zooms in, the background stretches behind the subject',
  arc: 'camera arcs in a smooth half circle around the subject',
  followBehind: 'camera follows close behind the subject as they walk forward',
  aerial: 'high aerial drone shot gliding slowly over the scene',
  fpv: 'fast FPV drone flight weaving low through the scene toward the subject',
}

export const IMAGE_RATIOS = ['1:1', '1:2', '2:1', '9:16', '16:9', '3:4', '4:3', '3:2', '2:3', '5:4', '4:5', '21:9', '9:21']
export const VIDEO_RATIOS = ['21:9', '16:9', '4:3', '1:1', '3:4', '9:16']
export const AUTO_RATIO = 'auto'
export const QUALITIES = ['low', 'standard', 'high', 'ultra', 'max']
export const RESOLUTIONS = ['1K', '2K', '4K']
export const BACKGROUNDS = ['auto', 'keep', 'transparent']
export const COUNTS = [1, 2, 4]
export const VIDEO_COUNTS = [1, 2, 3, 4]
export const VIDEO_DURATIONS = [5, 8, 10, 15]
export const AUDIO_DURATIONS = [30, 60, 120, 180, 240]
export const SFX_DURATIONS = [5, 10, 20, 30, 47]
/** Speaker ids: the server maps each to a voice of the speech model's provider (see server/channels/voices.ts). */
export const VOICES = ['zf_xiaoxiao', 'zf_xiaobei', 'zf_xiaoyi', 'zm_yunxi', 'zm_yunjian', 'zm_yunyang', 'af_heart', 'af_bella', 'am_adam', 'am_michael', 'bf_emma', 'bm_george', 'jf_alpha', 'jm_kumo']
export const HAN = /[㐀-鿿]/
export const KANA = /[぀-ヿ]/
export const textVoice = (text: string) => (KANA.test(text) ? 'jf_alpha' : HAN.test(text) ? 'zf_xiaoxiao' : 'af_heart')

/** The longest take a chain of continuations makes for "long" mode. */
export const ONE_PASS_MAX = 30
export const ANY_DURATION: [number, number] = [1, 30]
export const durationsOf = (id: string) => modelOf(id)?.durations ?? ANY_DURATION

export function ratioOf(ratio: string): number {
  if (ratio === AUTO_RATIO) return 16 / 9
  const [a, b] = ratio.split(':').map(Number)
  return a / b
}
