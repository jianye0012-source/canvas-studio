import { t } from '../platform/i18n'
import { ask } from '../platform/llm'
import { fill } from '../platform/prompt'
import soundName from './prompts/sound-name.md?raw'

export const SAM_AUDIO = 'facebook/sam-audio-base'

export const SFX = 'sound-extract'

export const STEM_MODEL = 'hdemucs_high_trained.pt'

export const STEMS = 'stem-separate'


export const stemName = (stem: 'vocals' | 'instrumental' | 'sfx', name: string) => t(`pav.stemName.${stem}`, name)

const SYSTEM = fill(soundName)

/** The description as the short English phrase the separation model was trained on; as written when no agent can translate it. */
export async function soundQuery(text: string): Promise<string> {
  const phrase = /^[\x20-\x7e]+$/.test(text) ? text : await ask(text, SYSTEM).catch(() => text)
  return phrase.replace(/["'.]/g, '').trim().toLowerCase()
}
