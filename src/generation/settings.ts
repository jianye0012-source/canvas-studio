import type { Attachment } from './attachment'
import type { Direction } from '../direction/direction'
import type { Keyframe } from './keyframes'
/** A LoRA pick: ComfyReel's local LoRAs; kept on old projects, unused with cloud models. */
export interface LoraPick { name: string; strength: number }
import type { Kind, VideoMode } from './models'
import type { Shot } from './shots'
import { lang } from '../platform/i18n'
import { defaultResolution, defaultVideoResolution } from './defaults'

interface Framed {
  ratio: string
  quality: string
  resolution: string
  count: number
}

export interface ImageSettings extends Framed {
  background?: string
  direction?: Direction
  seed?: number
  steps?: number
  size?: [number, number]
  loras?: LoraPick[]
}

export interface VideoSettings extends Framed {
  duration: number
  mode?: VideoMode
  tail?: number
  cameras?: string[]
  effect?: string
  attachment?: Attachment
  direction?: Direction
  seed?: number
  shots?: Shot[]
  keyframes?: Keyframe[]
  loras?: LoraPick[]
  /** An exact frame size, in place of what the ratio and resolution give. */
  size?: [number, number]
  /** The draft video node this one is the final cut of. */
  finalOf?: string
  /** First and last frame mode: the second picture is the first frame. */
  swapFrames?: boolean
  /** How firmly a connected motion control (depth or pose video) steers the video, 0.1 to 1. */
  controlStrength?: number
  /** A long-video take of one continuous shot longer than a single run: made in one pass with context windows, up to 30 s. */
  oneTake?: boolean
  /** Long video: film the continuing parts of each shot together in one pass with context windows instead of part by part. */
  onePass?: boolean
}

export interface SpeechSettings {
  voice?: string
  voiceRef?: string
  speed?: number
  emotion?: string
  intensity?: number
  pitch?: number
  volume?: number
  stability?: number
  modify?: [number, number, number]
  soundEffect?: string
}

interface MusicSettings {
  duration: number
  lyrics?: string
}

export type AudioSettings = SpeechSettings & MusicSettings

interface ScriptSettings {
  ratio: string
  preset?: string
}

interface LayoutSettings {
  ratio: string
}

type NoSettings = Record<never, never>

export interface SettingsOf {
  text: NoSettings
  image: ImageSettings
  video: VideoSettings
  audio: AudioSettings
  script: ScriptSettings
  group: LayoutSettings
  director3d: LayoutSettings
  memo: NoSettings
  style: Direction
}

export type Settings = SettingsOf[Kind]

const DEFAULTS: { [K in Kind]: () => SettingsOf[K] } = {
  text: () => ({}),
  image: () => ({ ratio: '16:9', quality: 'standard', resolution: defaultResolution(), count: 1 }),
  video: () => ({ ratio: '16:9', quality: 'standard', resolution: defaultVideoResolution(), count: 1, duration: 5 }),
  audio: () => ({ duration: 30, voice: lang === 'zh' ? 'zf_xiaoxiao' : 'af_heart' }),
  script: () => ({ ratio: '16:9' }),
  group: () => ({ ratio: '16:9' }),
  director3d: () => ({ ratio: '16:9' }),
  memo: () => ({}),
  style: () => ({}),
}

export const defaultSettings = <K extends Kind>(kind: K): SettingsOf[K] => DEFAULTS[kind]()

const FRAMED = ['ratio', 'quality', 'resolution', 'count'] as const

export const REQUIRED: { [K in Kind]: readonly (keyof SettingsOf[K])[] } = {
  text: [],
  image: FRAMED,
  video: [...FRAMED, 'duration'],
  audio: ['duration'],
  script: ['ratio'],
  group: ['ratio'],
  director3d: ['ratio'],
  memo: [],
  style: [],
}

const SPEECH = ['voice', 'voiceRef', 'speed', 'emotion', 'intensity', 'pitch', 'volume', 'stability', 'modify', 'soundEffect'] as const

export const SETTING_KEYS: { [K in Kind]: readonly (keyof SettingsOf[K])[] } = {
  text: [],
  image: [...FRAMED, 'background', 'direction', 'seed', 'steps', 'size', 'loras'],
  video: [...FRAMED, 'duration', 'mode', 'cameras', 'effect', 'attachment', 'direction', 'seed', 'shots', 'keyframes', 'loras', 'swapFrames'],
  audio: [...SPEECH, 'duration', 'lyrics'],
  script: ['ratio', 'preset'],
  group: ['ratio'],
  director3d: ['ratio'],
  memo: [],
  style: ['style', 'lighting', 'styling', 'palette', 'composition', 'rhythm', 'camera'],
}
