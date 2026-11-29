import type { Post } from '../platform/gateway/tasks'
import type { SpeechSettings } from '../generation/settings'

/** Feature names the menus use to say whether a step is available; all of them run on the server now. */
export const VOICE_DESIGN = 'voice-design'
export const COSYVOICE = 'speech-clone'
export const PITCH = 'audio-pitch'
export const DENOISE = 'speech-denoise'
export const VOICE_FX = 'voice-effect'
export const SOUND_EFFECTS = ['none', 'spacious_echo', 'auditorium_echo', 'lofi_telephone', 'robotic']

/** Generated sound effects come out far quieter than voices: they and music are brought to a set level. */
export const SFX_LEVEL_DB = -20
export const MUSIC_LEVEL_DB = -18

/** The sound steps the server runs after a speech model: pitch, voice effect, volume. */
export function speechPost(settings: SpeechSettings): Post | undefined {
  const [pitch, intensity, timbre] = settings.modify ?? [0, 0, 0]
  const db = Math.round(20 * Math.log10(settings.volume ?? 1))
  const audio: NonNullable<Post['audio']> = {}
  if (settings.pitch) audio.semitones = settings.pitch
  if (pitch || intensity || timbre || (settings.soundEffect && settings.soundEffect !== 'none')) audio.voice = { pitch, intensity, timbre, effect: settings.soundEffect ?? 'none' }
  if (db) audio.db = db
  return Object.keys(audio).length ? { audio } : undefined
}

const MOODS: Record<string, string> = { Happy: '开心', Angry: '生气', Sad: '伤心', Fear: '害怕', Hate: '厌恶', Low: '低落', Surprise: '惊讶', Neutral: '平静' }

/** Speech models of the OpenAI and MiniMax kind take an emotion name; the others take a spoken instruction. */
export const EMOTION_IDS: Record<string, string> = { Happy: 'happy', Angry: 'angry', Sad: 'sad', Fear: 'fearful', Hate: 'disgusted', Low: 'sad', Surprise: 'surprised', Neutral: 'neutral' }

export function speechInstruct({ emotion, intensity = 0.8, stability }: SpeechSettings): string {
  const mood = emotion ? `请用${intensity < 0.4 ? '略带' : intensity > 1 ? '非常' : ''}${MOODS[emotion]}的语气说。` : ''
  const steady = stability === undefined ? '' : stability >= 0.7 ? '语气平稳均匀。' : stability <= 0.3 ? '语气起伏丰富，富有表现力。' : ''
  return mood + steady
}

export const cosyInstruct = speechInstruct

export const FILLERS: Record<string, string> = {
  laughs: '[laughter]',
  breath: '[breath]',
  pant: '[quick_breath]',
  sighs: '[sigh]',
  coughs: '[cough]',
  emm: '[mn]',
  hissing: '[hissing]',
  'lip-smacking': '[lipsmack]',
}

const FILLER = new RegExp(`\\((${Object.keys(FILLERS).join('|')})\\)`, 'g')

export const fillerTags = (text: string, tags: boolean) => text.replace(FILLER, (_, k: string) => (tags ? FILLERS[k] : ''))
