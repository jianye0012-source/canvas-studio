import { create } from 'zustand'

import { HAN, KANA } from '../generation/models'
import type { Voice } from '../library/library'

type Lang = 'zh' | 'ja'

/** Cloud speech models read Chinese and Japanese themselves; ComfyReel's Kokoro checks are kept as always-true stand-ins. */
export const useKokoroReads = create<Partial<Record<Lang, boolean>> & { known: boolean }>(() => ({ zh: true, ja: true, known: true }))

export function checkKokoro(): Promise<void> {
  return Promise.resolve()
}

export const speechLang = (text: string): Lang | null => (KANA.test(text) ? 'ja' : HAN.test(text) ? 'zh' : null)

export function readsInstead(_model: string, _text: string): string | null {
  return null
}

export function kokoroMumbles(_text: string): boolean {
  return false
}

export const standInVoice = (voices: Voice[], lang: Lang, speaker = ''): Voice | undefined => {
  const gender = /^.m_/.test(speaker) ? 'male' : 'female'
  const builtin = voices.filter((v) => v.builtin && v.lang === lang)
  return builtin.find((v) => v.gender === gender) ?? builtin[0]
}

export async function kokoroStandIn(_text: string, _speaker?: string): Promise<{ model: string; reference: string } | null> {
  return null
}
