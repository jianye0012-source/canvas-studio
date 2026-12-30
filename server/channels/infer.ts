import { kindsOfPath } from './protocols/runninghub'
import type { ModelKind, ProtocolId } from './types'

const IMAGE = /(gpt-image|dall-?e|imagen|seedream|seededit|flux|sdxl|stable-?diffusion|\bsd3|kolors|qwen-image|wanx|wan[\d.]*-t2i|t2i|text2image|jimeng|midjourney|\bmj[-_]|ideogram|recraft|hidream|cogview|kling-image|kolors|image-preview|-image\b|image-\d|nano-?banana|hunyuan-image|z-image|janus)/i
const IMAGE_EDIT = /(edit|seededit|gpt-image|flux-kontext|kontext|qwen-image-edit|image-preview|nano-?banana|gemini.*image|seedream-?[45]|i2i|omni-image|wan[\d.]*-i2i|instruct-pix)/i
const VIDEO = /(video|sora|veo|kling-v|kling-?\d|kling[\d.-]*(master|pro|std|turbo)|seedance|hailuo|t2v|i2v|wan[\d.]*-(t2v|i2v|r2v|flf|kf2v|vace)|vidu|runway|\bgen-?[34]|luma|\bray-|pika|cogvideo|hunyuan-video|pixverse|s2v|minimax-h|happyhorse|happywan|director)/i
const SPEECH = /(tts|text-to-speech|speech-[\d.]+|\bt2a|cosyvoice|sambert|speech-0|speech-2|qwen-tts|voice-|cloning|elevenlabs|fish-?audio)/i
const TRANSCRIBE = /(whisper|transcri|\basr\b|paraformer|sensevoice|fun-asr|qwen-audio-asr|speech-to-text|stt)/i
const MUSIC = /(music|suno|udio|lyria|song)/i
const SFX = /(sound-?effect|sfx|audio-gen|stable-audio|foley)/i
const DEPTH = /(depth|moge|marigold|zoedepth|\bmidas\b|\bdpt-)/i
const EMBED = /(embed|bge-|rerank|moderation|text-search|similarity)/i
const VISION = /(vision|-vl|vl-|\bvl\b|gpt-4o|gpt-4\.1|gpt-5|o[134](-|$)|claude|gemini|qwen[\d.]*-(vl|omni|max|plus)|qvq|glm-4[.\d]*v|glm-4\.5v|doubao.*(vision|seed-1\.[68])|seed-1\.[68]|kimi-(k2|latest|vl)|llava|pixtral|internvl|minicpm-v|grok-[234]|step-1v|llama-4|mistral-(medium|small)-3)/i

/** A first guess at what a model is for, from its id. The user corrects it in the channel's model list. */
export function inferKinds(id: string, protocol?: ProtocolId): ModelKind[] {
  // RunningHub model ids are endpoint paths ("seedream-v4.7/image-to-image"), so the path says what they do
  if (protocol === 'runninghub') return kindsOfPath(id)
  const name = id.toLowerCase()
  if (EMBED.test(name)) return ['embedding']
  if (DEPTH.test(name) && !/flux|lora|controlnet/.test(name)) return ['depth']
  if (TRANSCRIBE.test(name)) return ['transcribe']
  if (SPEECH.test(name) && !/gpt-4o(?!-mini-tts)|realtime/.test(name)) return ['speech']
  if (MUSIC.test(name) && !/musicgen-small-chat/.test(name)) return ['music']
  if (SFX.test(name)) return ['sfx']
  if (VIDEO.test(name) && !/video-?understand|vl/.test(name)) return ['video']
  if (IMAGE.test(name) && !/vision|-vl|understand/.test(name)) {
    if (/gemini/.test(name) || /image-preview|nano-?banana/.test(name)) return ['image', 'image-edit', 'vision']
    return IMAGE_EDIT.test(name) ? ['image', 'image-edit'] : ['image']
  }
  if (protocol === 'kling') return ['video']
  const kinds: ModelKind[] = ['text']
  if (VISION.test(name)) kinds.push('vision')
  return kinds
}
